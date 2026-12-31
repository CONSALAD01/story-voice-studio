import { GoogleGenAI } from '@google/genai';
import { CONTENT_MODES, PREBUILT_VOICES, STORY_GENRES, buildGenreStyleHint } from '../data/voices';
import { base64ToWavBlob, getWavDurationSec, mergeWavSegments } from './wavUtils';
import { makeId, normalizeFirstPersonSpeaker } from './scriptParser';

// Ordered fallback chain of verified Free-Tier-capable Gemini text models for AI Script Director
const DIRECTOR_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
];
const HIGH_FIDELITY_TTS_MODEL = 'gemini-3.8-flash-tts';

/**
 * Applies user-defined pronunciation fixes (e.g. "វិទូ = វិតូ") right before sending text to Gemini TTS,
 * without altering the displayed script or exported .srt subtitles.
 */
export function applyPronunciationFixes(text, rulesText = '') {
  let out = String(text || '');
  if (!out || !rulesText || !String(rulesText).trim()) return out;

  const lines = String(rulesText).split(/\r?\n/);
  for (const raw of lines) {
    const cleaned = raw.trim();
    if (!cleaned || cleaned.startsWith('#')) continue;
    const sepIdx = cleaned.search(/[=→]/);
    if (sepIdx <= 0) continue;
    const from = cleaned.slice(0, sepIdx).trim();
    const to = cleaned.slice(sepIdx + 1).replace(/^>/, '').trim();
    if (from && to && from !== to) {
      out = out.split(from).join(to);
    }
  }
  return out;
}

function createClient(apiKey, apiVersion = 'v1beta') {
  const key = String(apiKey || '').trim();
  if (!key) {
    throw new Error('Please add your Google AI Studio API Key in Settings first.');
  }
  return apiVersion
    ? new GoogleGenAI({ apiKey: key, httpOptions: { apiVersion } })
    : new GoogleGenAI({ apiKey: key });
}

function isBillingOrPrepaymentError(rawMsg) {
  const lower = String(rawMsg || '').toLowerCase();
  return (
    lower.includes('402') ||
    lower.includes('prepayment') ||
    lower.includes('credits are depleted') ||
    lower.includes('payment required') ||
    lower.includes('billing')
  );
}

function isActualRateLimitError(rawMsg) {
  if (isBillingOrPrepaymentError(rawMsg)) {
    return false;
  }
  const lower = String(rawMsg || '').toLowerCase();
  return (
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('too many requests') ||
    lower.includes('rate limit') ||
    lower.includes('rate_limit') ||
    lower.includes('quota')
  );
}

function compactApiDetail(err) {
  const raw = String(err?.message || err || '').replace(/\s+/g, ' ').trim();
  return raw.length > 220 ? `${raw.slice(0, 220)}…` : raw;
}

function friendlyApiError(err) {
  const msg = compactApiDetail(err);
  const lower = msg.toLowerCase();
  if (msg.includes('API_KEY_INVALID') || lower.includes('401')) {
    return `Invalid API key. Check your key in Google AI Studio. (${msg})`;
  }
  if (isBillingOrPrepaymentError(msg)) {
    return `Prepayment credits depleted on this API key. Top up in Google AI Studio or switch to a Free Tier key. (${msg})`;
  }
  if (lower.includes('403') || lower.includes('permission')) {
    return `API key permission denied or restricted. (${msg})`;
  }
  if (isActualRateLimitError(msg)) {
    return `Rate limit / quota hit (${msg})`;
  }
  return msg;
}

function extractTextFromInteraction(interaction) {
  if (interaction?.output_text && typeof interaction.output_text === 'string') {
    return interaction.output_text;
  }
  // Fallback: manually scan steps[].content[] for text parts
  const parts = [];
  for (const step of interaction?.steps || []) {
    if (step?.type === 'model_output' || Array.isArray(step?.content)) {
      for (const item of step.content || []) {
        if (item?.type === 'text' && typeof item.text === 'string') {
          parts.push(item.text);
        }
      }
    }
  }
  return parts.join('\n').trim();
}

function parseJsonFlexibly(rawText) {
  let cleaned = String(rawText || '').trim();
  if (!cleaned) {
    throw new Error('AI Director returned an empty response.');
  }
  // Strip markdown code fences if present
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    // Attempt extracting outermost JSON object
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('AI Director returned invalid JSON. Please try again.');
  }
}

export async function testApiKey(apiKey) {
  let lastError = 'Connection failed.';
  for (const model of DIRECTOR_MODELS) {
    try {
      const ai = createClient(apiKey, null);
      const interaction = await ai.interactions.create({
        model,
        input: 'Reply with only the word OK.',
        store: false,
      });
      return { ok: true, model, reply: extractTextFromInteraction(interaction) || 'OK' };
    } catch (err) {
      lastError = friendlyApiError(err);
      const raw = String(err?.message || err);
      if (raw.includes('API_KEY_INVALID') || raw.includes('401')) {
        break;
      }
    }
  }
  return { ok: false, error: lastError };
}

/**
 * Splits a bilingual line that mixes English/Latin and Khmer script into pure-language segments
 * while keeping inline vocal tags (<laugh>, <chuckle>, <short pause>, etc.) attached accurately.
 */
export function splitBilingualSegments(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return [];

  const withoutTags = text.replace(/<[^>]+>/g, ' ');
  const hasKhmer = /[\u1780-\u17FF]/.test(withoutTags);
  const hasEnglish = /[A-Za-z]{2,}/.test(withoutTags);

  if (!hasKhmer || !hasEnglish) {
    return [{ lang: hasKhmer ? 'km' : 'en', text }];
  }

  const tokenRegex = /(<[^>]+>|[\u1780-\u17FF]+|[A-Za-z]+(?:['’][A-Za-z]+)?|[^<\u1780-\u17FFA-Za-z]+)/g;
  const tokens = text.match(tokenRegex) || [text];

  const segments = [];
  let pendingPrefix = '';

  const pushToLang = (lang, chunk) => {
    const last = segments[segments.length - 1];
    if (last && last.lang === lang) {
      last.text += chunk;
    } else {
      segments.push({ lang, text: chunk });
    }
  };

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.startsWith('<') && tok.endsWith('>')) {
      let nextLang = null;
      for (let j = i + 1; j < tokens.length; j++) {
        if (/[\u1780-\u17FF]/.test(tokens[j])) {
          nextLang = 'km';
          break;
        }
        if (/[A-Za-z]/.test(tokens[j])) {
          nextLang = 'en';
          break;
        }
      }
      const curLang = segments[segments.length - 1]?.lang || null;
      if (nextLang && nextLang !== curLang) {
        pendingPrefix += (pendingPrefix ? ' ' : '') + tok;
      } else if (curLang) {
        segments[segments.length - 1].text += tok;
      } else {
        pendingPrefix += tok;
      }
    } else if (/[\u1780-\u17FF]/.test(tok)) {
      const piece = pendingPrefix ? `${pendingPrefix} ${tok}` : tok;
      pendingPrefix = '';
      pushToLang('km', piece);
    } else if (/[A-Za-z]/.test(tok)) {
      const piece = pendingPrefix ? `${pendingPrefix} ${tok}` : tok;
      pendingPrefix = '';
      pushToLang('en', piece);
    } else {
      if (segments.length > 0 && !pendingPrefix) {
        segments[segments.length - 1].text += tok;
      } else {
        pendingPrefix += tok;
      }
    }
  }

  if (pendingPrefix && segments.length > 0) {
    segments[segments.length - 1].text += pendingPrefix;
  }

  return segments
    .map((s) => ({ lang: s.lang, text: s.text.trim() }))
    .filter((s) => s.text.replace(/<[^>]+>/g, '').trim().length > 0);
}

const DIRECTOR_JSON_SCHEMA = {
  type: 'object',
  properties: {
    projectTitle: {
      type: 'string',
      description: 'Short memorable title for this episode or lesson.',
    },
    detectedLanguage: {
      type: 'string',
      description: 'Primary language(s) detected in the script (e.g. Khmer, English, Khmer + English).',
    },
    cast: {
      type: 'array',
      description: 'All distinct speakers/characters appearing in the script.',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Short clean speaker name (e.g. Narrator, Sokha, Teacher).' },
          role: { type: 'string', description: 'Brief voice archetype (e.g. Young female lead, Warm teacher).' },
          suggestedVoice: {
            type: 'string',
            description: 'Exact voice ID from the allowed Gemini 3.8 studio voice list.',
          },
        },
        required: ['name', 'role', 'suggestedVoice'],
      },
    },
    scenes: {
      type: 'array',
      description: 'Ordered scenes containing individual voiceover/dialogue lines ready for TTS.',
      items: {
        type: 'object',
        properties: {
          sceneNumber: { type: 'integer' },
          sceneTitle: { type: 'string' },
          mood: { type: 'string', description: 'Short scene atmosphere (e.g. Rainy emotional tension).' },
          lines: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                speaker: { type: 'string', description: 'Must exactly match a name in cast[].' },
                text: {
                  type: 'string',
                  description:
                    'Exact verbatim spoken line in the script language. May include subtle English inline vocal tags like <sigh>, <laugh>, <gasp>, <chuckle>, <short pause>, <long pause> where natural. Do NOT include stage directions or speaker prefixes here.',
                },
                style: {
                  type: 'string',
                  description:
                    'Concise English acting/tone instruction for Gemini TTS speech_metadata.style.',
                },
                pauseAfterMs: {
                  type: 'integer',
                  description: 'Natural silence pause after this line in milliseconds (typically 250 to 900).',
                },
              },
              required: ['speaker', 'text', 'style', 'pauseAfterMs'],
            },
          },
        },
        required: ['sceneNumber', 'sceneTitle', 'mood', 'lines'],
      },
    },
  },
  required: ['projectTitle', 'detectedLanguage', 'cast', 'scenes'],
};

/**
 * Builds a complete, copy-paste-ready Voice Director prompt for the user's own Gemini Pro app
 * (gemini.google.com) so they can split & direct scripts at 0 API quota cost and paste the JSON back.
 */
export function buildGeminiProDirectorPrompt({
  rawInput,
  contentMode = 'anime',
  genres = [],
  languageMode = 'auto',
  quotaSaver = false,
  narratorGender = 'male',
  narratorAge = 'adult',
  voiceVault = {},
}) {
  const modeObj = CONTENT_MODES.find((m) => m.id === contentMode) || CONTENT_MODES[0];
  const genreLabels = (genres || [])
    .map((id) => STORY_GENRES.find((g) => g.id === id)?.label)
    .filter(Boolean);
  const genreHint = buildGenreStyleHint(genres);
  const allowedVoicesList = PREBUILT_VOICES.map(
    (v) => `${v.id} (${v.gender}, ${v.ageTag}, ${v.trait}: ${v.bestFor})`
  ).join('\n');
  const vaultSummary = Object.entries(voiceVault)
    .map(([k, v]) => `- ${v.name || k}: "${v.voice}"`)
    .join('\n');

  const languageRule =
    languageMode === 'km'
      ? 'Keep all spoken lines in natural Khmer script (ភាសាខ្មែរ). Never translate Khmer to English.'
      : languageMode === 'en'
        ? 'Keep all spoken lines in natural English.'
        : languageMode === 'km-en'
          ? 'Preserve bilingual Khmer + English cleanly. IMPORTANT: whenever a speaker switches between a full English sentence and a Khmer sentence, split them into consecutive separate lines by the same speaker so each language gets 100% native pronunciation.'
          : 'Preserve the EXACT language(s) of the input script (including Khmer, English, or bilingual). When switching between full English and Khmer sentences, split them into consecutive separate lines so Khmer pronunciation stays crystal clear.';

  const pacingRule = quotaSaver
    ? 'QUOTA SAVER MODE (FREE-TIER EPISODE PACKER): Keep single-speaker narration cohesive and group consecutive turns cleanly so the app can pack a 5–10 min script into minimal API calls (1–3 blocks total). Only create separate speaker turns when another distinct character actually speaks.'
    : 'Break into clear scenes and bite-sized spoken lines (1–3 sentences per line) so each line is easy to listen to and re-roll individually.';

  return `You are my Voice Director for Story Voice Studio (powered by Google Gemini 3.8 TTS).

CONTENT TYPE: ${modeObj.label}
${genreLabels.length ? `STORY GENRES: ${genreLabels.join(' + ')} (blend these moods naturally: ${genreHint})` : ''}
DIRECTION STYLE: ${modeObj.directorPrompt}
PREFERRED NARRATOR VOICE: ${narratorGender} (${narratorAge}) — match each character's gender strictly using the male/female labels below!
LANGUAGE RULE: ${languageRule}
PACING RULE: ${pacingRule}

STRICT OUTPUT RULES:
1. Reply with ONLY ONE valid JSON code block (\`\`\`json ... \`\`\`) and no extra commentary.
2. FIRST-PERSON NARRATOR RULE: If the story is narrated in first person ("ខ្ញុំ" / "I" / "Me") AND the narrator also speaks dialogue inside the story, use the SAME single speaker name "Narrator" for BOTH their narration and their dialogue lines. NEVER split the first-person protagonist into two separate speakers ("Narrator" + "Me"/"ខ្ញុំ").
3. Put ONLY the exact spoken words inside "text" (NEVER include speaker names or stage directions like "(angrily)").
4. Put ONLY short situational emotion/pace in "style" (2–5 concise English words like "calm storytelling", "tense whisper", "playful chuckle"). NEVER put long character bios or age descriptions in "style" so each speaker's voice stays 100% consistent.
5. Sparingly insert official English inline vocal tags inside "text" ONLY where natural: <short pause>, <long pause>, <sigh>, <laugh>, <chuckle>, <gasp>, <breath>, <whispers>, <cry>, <giggle>. Keep inline tags in English even for Khmer lines.
6. Use simple clean speaker names (avoid ambiguous romanizations like "th" for Khmer unaspirated "ត"/"ទ").
7. Pick each speaker's "voice" ONLY from this exact Gemini 3.8 Studio Voice list:
${allowedVoicesList}
${vaultSummary ? `\nMY SAVED CHARACTER VOICE VAULT (use these voices if the same character appears):\n${vaultSummary}` : ''}

EXACT JSON FORMAT TO RETURN:
\`\`\`json
{
  "projectTitle": "Short Episode Title",
  "contentMode": "${modeObj.id}",
  "cast": [
    { "name": "Narrator", "role": "Warm storyteller", "voice": "${narratorGender === 'female' ? 'Aoede' : 'Charon'}" }
  ],
  "scenes": [
    {
      "sceneNumber": 1,
      "sceneTitle": "Scene Title",
      "mood": "Short scene atmosphere",
      "lines": [
        {
          "speaker": "Narrator",
          "voice": "${narratorGender === 'female' ? 'Aoede' : 'Charon'}",
          "style": "calm, suspenseful storytelling",
          "text": "Exact spoken words here...",
          "pauseAfterMs": 350
        }
      ]
    }
  ]
}
\`\`\`

HERE IS MY SCRIPT TO DIRECT:
"""
${String(rawInput || '').trim()}
"""`;
}

/**
 * Uses Gemini (starting with gemini-4-hydrogen, falling back automatically to gemini-3.8-flash
 * or gemini-3.5-flash-lite if needed) to split any raw story, screenplay, lesson, or workflow JSON
 * into clean scene-by-scene TTS lines with character casting, style directions, and vocal tags.
 */
export async function directScriptWithAI({
  apiKey,
  rawInput,
  contentMode = 'anime',
  genres = [],
  languageMode = 'auto',
  quotaSaver = false,
  narratorGender = 'male',
  narratorAge = 'adult',
  voiceVault = {},
}) {
  const modeObj = CONTENT_MODES.find((m) => m.id === contentMode) || CONTENT_MODES[0];
  const genreLabels = (genres || [])
    .map((id) => STORY_GENRES.find((g) => g.id === id)?.label)
    .filter(Boolean);
  const genreHint = buildGenreStyleHint(genres);
  const defaultVoiceId = narratorGender === 'female' ? 'Aoede' : 'Charon';

  const allowedVoicesList = PREBUILT_VOICES.map(
    (v) => `${v.id} (${v.gender}, ${v.ageTag}, ${v.trait}: ${v.bestFor})`
  ).join('\n');
  const vaultSummary = Object.entries(voiceVault)
    .map(([k, v]) => `- ${v.name || k}: use voice "${v.voice}"`)
    .join('\n');

  const languageRule =
    languageMode === 'km'
      ? 'Keep all spoken lines in natural Khmer script (ភាសាខ្មែរ). Do not translate Khmer to English.'
      : languageMode === 'en'
        ? 'Keep all spoken lines in natural English.'
        : languageMode === 'km-en'
          ? 'Preserve bilingual Khmer + English cleanly. IMPORTANT: whenever a speaker switches between a full English sentence and a Khmer sentence, split them into consecutive separate lines by the same speaker so each language gets 100% native pronunciation.'
          : 'Automatically preserve the EXACT language(s) of the input script (including Khmer, English, or bilingual). When a script switches between full English and Khmer sentences, prefer splitting them into consecutive separate lines so Khmer pronunciation stays crystal clear.';

  const pacingRule = quotaSaver
    ? 'QUOTA SAVER (FREE-TIER EPISODE PACKER): Keep consecutive narration paragraphs spoken by the SAME speaker grouped cleanly (fewer, longer coherent narration lines) so the episode takes minimal TTS requests, while separating only when a distinct character speaks.'
    : 'Break the input into clear scenes and bite-sized spoken lines (ideally 1–3 sentences per line so the creator can easily listen, edit, and re-roll individual lines).';

  const systemPrompt = `You are an expert Voice Director preparing a production-ready TTS script for Google Gemini 3.8 TTS.

CONTENT MODE: ${modeObj.label}
${genreLabels.length ? `STORY GENRES: ${genreLabels.join(' + ')} (blend moods: ${genreHint})` : ''}
DIRECTION STYLE: ${modeObj.directorPrompt}
PREFERRED NARRATOR VOICE: ${narratorGender} (${narratorAge}) — match character genders strictly using the male/female voice tags below.

LANGUAGE RULE:
${languageRule}

CRITICAL RULES FOR GEMINI 3.8 TTS:
1. ${pacingRule}
2. FIRST-PERSON NARRATOR RULE: If the story is narrated in first person ("ខ្ញុំ" / "I" / "Me") AND that narrator also speaks dialogue in the story, assign the EXACT SAME speaker name "Narrator" to both their narration and their dialogue. Never create duplicate speakers for the first-person protagonist.
3. If the input is a JSON from an AI video/storytelling workflow, extract all spoken narration & dialogue accurately and ignore visual-only camera prompts unless needed to infer emotion/style.
4. Put ONLY short situational emotion/pace in "style" (2–5 concise English words like "calm storytelling", "tense whisper"). Never put long character bios or age descriptions in "style".
5. Put ONLY the exact words to be spoken in "text" (NEVER put speaker names or stage directions like "(angrily)" in "text").
6. Sparingly add official English inline vocal tags inside "text" ONLY where emotionally authentic: <short pause>, <long pause>, <sigh>, <laugh>, <chuckle>, <gasp>, <breath>, <whispers>, <cry>, <giggle>. Even for Khmer scripts, keep inline tags in English angle brackets.
7. Choose the best matching "suggestedVoice" for each character from this exact list:
${allowedVoicesList}
${vaultSummary ? `\nRECURRING CHARACTER VOICE VAULT (prefer these voices if the same character appears):\n${vaultSummary}` : ''}

Return ONLY valid JSON matching the schema: { projectTitle, detectedLanguage, cast: [{ name, role, suggestedVoice }], scenes: [{ sceneNumber, sceneTitle, mood, lines: [{ speaker, text, style, pauseAfterMs }] }] }.`;

  const userPrompt = `Direct and split the following script into scenes and TTS lines:\n\n${rawInput}`;

  let parsed = null;
  let usedModel = '';
  let lastErr = null;

  const aiV1 = createClient(apiKey, null);

  for (const model of DIRECTOR_MODELS) {
    try {
      let interaction;
      const baseReq = {
        model,
        system_instruction: systemPrompt,
        input: userPrompt,
        store: false,
        generation_config: {
          thinking_level: 'low',
        },
      };

      try {
        interaction = await aiV1.interactions.create({
          ...baseReq,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: DIRECTOR_JSON_SCHEMA,
          },
        });
      } catch (schemaErr) {
        const errStr = String(schemaErr?.message || schemaErr);
        if (errStr.includes('API_KEY_INVALID') || errStr.includes('401') || isBillingOrPrepaymentError(errStr)) {
          throw schemaErr;
        }
        // Stage 2: retry with JSON MIME type only (without strict schema)
        try {
          interaction = await aiV1.interactions.create({
            ...baseReq,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
            },
          });
        } catch (mimeErr) {
          const mimeStr = String(mimeErr?.message || mimeErr);
          if (mimeStr.includes('API_KEY_INVALID') || mimeStr.includes('401') || isBillingOrPrepaymentError(mimeStr)) {
            throw mimeErr;
          }
          // Stage 3: plain text response (some models reject response_format or thinking_level on certain tiers)
          interaction = await aiV1.interactions.create({
            model,
            system_instruction: systemPrompt,
            input: `${userPrompt}\n\nRespond with ONLY valid raw JSON (no markdown explanation).`,
            store: false,
          });
        }
      }

      const rawText = extractTextFromInteraction(interaction);
      parsed = parseJsonFlexibly(rawText);
      if (parsed && Array.isArray(parsed.scenes) && parsed.scenes.length > 0) {
        usedModel = model;
        break;
      }
      throw new Error(`Model ${model} returned no scenes.`);
    } catch (err) {
      lastErr = err;
      const msg = String(err?.message || err);
      if (msg.includes('API_KEY_INVALID') || msg.includes('401')) {
        break;
      }
    }
  }

  if (!parsed || !Array.isArray(parsed.scenes) || parsed.scenes.length === 0) {
    throw new Error(friendlyApiError(lastErr || new Error('AI Director could not split this script.')));
  }

  const castMap = {};
  const validIds = new Set(PREBUILT_VOICES.map((v) => v.id));

  (parsed.cast || []).forEach((c) => {
    const name = normalizeFirstPersonSpeaker(c.name);
    const vaultMatch = voiceVault[name.toLowerCase()];
    const chosenVoice = vaultMatch?.voice
      ? vaultMatch.voice
      : validIds.has(c.suggestedVoice)
        ? c.suggestedVoice
        : defaultVoiceId;

    if (!castMap[name]) {
      castMap[name] = {
        name,
        role: c.role || '',
        voice: chosenVoice,
      };
    }
  });

  const scenes = (parsed.scenes || []).map((sc, idx) => ({
    id: makeId('sc'),
    sceneNumber: Number(sc.sceneNumber) || idx + 1,
    title: String(sc.sceneTitle || `Scene ${idx + 1}`).trim(),
    mood: String(sc.mood || '').trim(),
    lines: (sc.lines || [])
      .filter((ln) => ln && String(ln.text || '').trim())
      .map((ln) => {
        const spk = normalizeFirstPersonSpeaker(ln.speaker);
        if (!castMap[spk]) {
          castMap[spk] = { name: spk, role: '', voice: defaultVoiceId };
        }
        return {
          id: makeId('ln'),
          speaker: spk,
          text: String(ln.text || '').trim(),
          style: String(ln.style || 'natural expressive delivery').trim(),
          pauseAfterMs: Math.min(3000, Math.max(0, Number(ln.pauseAfterMs) || 300)),
          takeCount: 0,
          durationSec: 0,
          hasAudio: false,
        };
      }),
  }));

  const validScenes = scenes.filter((s) => s.lines.length > 0);
  if (validScenes.length === 0) {
    throw new Error('AI Director returned empty scenes. Please check your script text and try again.');
  }

  return {
    projectTitle: parsed.projectTitle || 'Directed Story',
    detectedLanguage: parsed.detectedLanguage || '',
    usedModel,
    cast: castMap,
    scenes: validScenes,
  };
}

async function synthesizeSingleTurn(ai, { model, text, voice, style }) {
  const contentBlock = {
    type: 'text',
    text: text.trim(),
  };

  if (style && style.trim()) {
    contentBlock.annotations = [
      {
        type: 'speech_metadata',
        style: style.trim(),
      },
    ];
  }

  const interaction = await ai.interactions.create({
    model,
    store: false,
    input: [
      {
        type: 'user_input',
        content: [contentBlock],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [{ voice: voice || 'Kore' }],
    },
  });

  const audio = interaction.output_audio;
  if (!audio?.data) {
    throw new Error('No audio returned by Gemini TTS. Try editing the line or switching voices.');
  }

  return base64ToWavBlob(audio.data, audio.mime_type || 'audio/wav');
}

export async function synthesizeLine({
  apiKey,
  model = HIGH_FIDELITY_TTS_MODEL,
  text,
  voice = 'Kore',
  style = '',
  smartBilingualSplit = true,
  pronunciationRules = '',
}) {
  try {
    const ai = createClient(apiKey, 'v1beta');
    const cleanText = applyPronunciationFixes(String(text || '').trim(), pronunciationRules);
    if (!cleanText) {
      throw new Error('Line text is empty.');
    }

    const baseStyle = String(style || '').trim();
    const segments = smartBilingualSplit
      ? splitBilingualSegments(cleanText)
      : [{ lang: /[\u1780-\u17FF]/.test(cleanText) ? 'km' : 'en', text: cleanText }];

    const buildStyleForLang = (segLang) => {
      if (segLang === 'km') {
        const khmerHint = 'clear native Cambodian Khmer pronunciation, natural Khmer diction';
        return baseStyle ? `${khmerHint}; ${baseStyle}` : khmerHint;
      }
      return baseStyle;
    };

    if (segments.length <= 1) {
      const seg = segments[0] || { lang: 'en', text: cleanText };
      const blob = await synthesizeSingleTurn(ai, {
        model,
        text: seg.text,
        voice,
        style: buildStyleForLang(seg.lang),
      });
      const durationSec = await getWavDurationSec(blob);
      return { blob, durationSec, bilingualSplitCount: 1 };
    }

    const wavParts = [];
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      const partBlob = await synthesizeSingleTurn(ai, {
        model,
        text: seg.text,
        voice,
        style: buildStyleForLang(seg.lang),
      });
      wavParts.push({
        blob: partBlob,
        pauseAfterMs: i < segments.length - 1 ? 110 : 0,
      });
    }

    const mergedBlob = await mergeWavSegments(wavParts);
    const durationSec = await getWavDurationSec(mergedBlob);
    return { blob: mergedBlob, durationSec, bilingualSplitCount: segments.length };
  } catch (err) {
    const rawMsg = err?.message || String(err);
    const wrapped = new Error(friendlyApiError(err));
    wrapped.isRateLimit = isActualRateLimitError(rawMsg);
    throw wrapped;
  }
}

/**
 * Synthesizes a multi-speaker dialogue block (up to 2 speakers in 1 SINGLE native Gemini 3.8 TTS API request!).
 * Automatically falls back to lossless per-turn stitching if either speaker uses a custom voice_... ID
 * or if more than 2 distinct speakers appear.
 */
export async function synthesizeDialogueTurns({
  apiKey,
  model = HIGH_FIDELITY_TTS_MODEL,
  turns = [],
  castMap = {},
  smartBilingualSplit = true,
  pronunciationRules = '',
}) {
  try {
    const cleanTurns = (turns || [])
      .map((t) => ({
        speaker: String(t.speaker || 'Narrator').trim() || 'Narrator',
        text: applyPronunciationFixes(String(t.text || '').trim(), pronunciationRules),
        style: String(t.style || '').trim(),
      }))
      .filter((t) => t.text.length > 0);

    if (cleanTurns.length === 0) {
      throw new Error('Dialogue block has no spoken text.');
    }

    const uniqueSpeakers = [...new Set(cleanTurns.map((t) => t.speaker))];
    if (uniqueSpeakers.length === 1) {
      const spk = uniqueSpeakers[0];
      const voice = castMap[spk]?.voice || 'Charon';
      return synthesizeLine({
        apiKey,
        model,
        text: cleanTurns.map((t) => t.text).join('\n\n'),
        voice,
        style: cleanTurns[0].style,
        smartBilingualSplit,
        pronunciationRules: '', // already applied above
      });
    }

    const isCorePrebuilt = (voiceId) =>
      Boolean(voiceId) && !String(voiceId).startsWith('voice_') && !String(voiceId).startsWith('voicekey_');

    const speakerConfigs = uniqueSpeakers.map((spk, idx) => ({
      speaker: spk,
      voice: castMap[spk]?.voice || (idx === 0 ? 'Charon' : 'Aoede'),
    }));

    const hasBilingualTurn =
      smartBilingualSplit &&
      cleanTurns.some((t) => splitBilingualSegments(t.text).length > 1);

    const canUseNativeMultiSpeaker =
      uniqueSpeakers.length === 2 &&
      speakerConfigs.every((sc) => isCorePrebuilt(sc.voice)) &&
      !hasBilingualTurn;

    if (canUseNativeMultiSpeaker) {
      const ai = createClient(apiKey, 'v1beta');
      const content = cleanTurns.map((turn) => {
        const hasKhmer = /[\u1780-\u17FF]/.test(turn.text.replace(/<[^>]+>/g, ''));
        const khmerHint = 'clear native Cambodian Khmer pronunciation, natural Khmer diction';
        const finalStyle = hasKhmer
          ? turn.style
            ? `${khmerHint}; ${turn.style}`
            : khmerHint
          : turn.style;

        const block = {
          type: 'text',
          text: turn.text,
          annotations: [
            {
              type: 'speech_metadata',
              speaker: turn.speaker,
              ...(finalStyle ? { style: finalStyle } : {}),
            },
          ],
        };
        return block;
      });

      const interaction = await ai.interactions.create({
        model,
        store: false,
        input: [
          {
            type: 'user_input',
            content,
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: {
            speakers: speakerConfigs,
          },
        },
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        throw new Error('No audio returned by Gemini multi-speaker TTS.');
      }
      const blob = base64ToWavBlob(audio.data, audio.mime_type || 'audio/wav');
      const durationSec = await getWavDurationSec(blob);
      return { blob, durationSec, nativeMultiSpeaker: true };
    }

    // Seamless fallback when custom voice_... IDs (e.g. Kid/Elder) or >2 speakers are used
    const wavParts = [];
    for (let i = 0; i < cleanTurns.length; i++) {
      const turn = cleanTurns[i];
      const voice = castMap[turn.speaker]?.voice || 'Charon';
      const part = await synthesizeLine({
        apiKey,
        model,
        text: turn.text,
        voice,
        style: turn.style,
        smartBilingualSplit,
        pronunciationRules: '', // already applied above
      });
      wavParts.push({
        blob: part.blob,
        pauseAfterMs: i < cleanTurns.length - 1 ? 180 : 0,
      });
    }
    const mergedBlob = await mergeWavSegments(wavParts);
    const durationSec = await getWavDurationSec(mergedBlob);
    return { blob: mergedBlob, durationSec, nativeMultiSpeaker: false };
  } catch (err) {
    const rawMsg = err?.message || String(err);
    const wrapped = new Error(friendlyApiError(err));
    wrapped.isRateLimit = isActualRateLimitError(rawMsg);
    throw wrapped;
  }
}

function inferAgeGroupFromText(text) {
  const s = String(text || '').toLowerCase();
  if (/\b(kid|child|boy|girl|5|6|7|8|9|10)\b/.test(s) && !/\b(16|17|18|19|50|60|70)\b/.test(s)) {
    return 'kid';
  }
  if (/\b(teen|teenager|youth|high school|13|14|15|16|17|18|19)\b/.test(s)) {
    return 'teen';
  }
  if (/\b(elder|elderly|grandfather|grandmother|grandpa|grandma|old|senior|60|65|68|70|75)\b/.test(s)) {
    return 'elder';
  }
  return 'adult';
}

const LITE_TTS_MODEL = 'gemini-3.8-flash-lite-tts';

/**
 * Designs a persistent custom voice persona (Kid, Teenager, Adult 40-50, Elder 60-75, Male or Female)
 * via Gemini 3.8 Voice Design (POST /v1beta/voices) and returns both the saved voice metadata
 * and an instant WAV preview blob.
 * Automatically falls back between Flash TTS and Flash-Lite TTS if one hits its Free Tier daily limit!
 */
export async function designCustomVoice({
  apiKey,
  model = HIGH_FIDELITY_TTS_MODEL,
  displayName,
  gender = 'male',
  ageGroup = 'adult',
  prompt,
}) {
  try {
    const ai = createClient(apiKey, 'v1beta');
    const cleanPrompt = String(prompt || '').trim();
    if (!cleanPrompt) {
      throw new Error('Please describe the voice you want to create.');
    }
    const cleanName = String(displayName || `${ageGroup} ${gender} voice`).trim().slice(0, 60);

    const primaryModel = model === LITE_TTS_MODEL ? LITE_TTS_MODEL : HIGH_FIDELITY_TTS_MODEL;
    const altModel = primaryModel === HIGH_FIDELITY_TTS_MODEL ? LITE_TTS_MODEL : HIGH_FIDELITY_TTS_MODEL;
    const modelsToTry = [primaryModel, altModel];

    let created = null;
    let usedModel = primaryModel;
    let lastErr = null;

    for (let i = 0; i < modelsToTry.length; i++) {
      const m = modelsToTry[i];
      try {
        created = await ai.voices.create({
          store: true,
          voice: {
            model: m,
            type: 'prompted',
            display_name: cleanName,
            gender: gender === 'female' ? 'female' : 'male',
            prompted: {
              input: cleanPrompt,
            },
          },
        });
        usedModel = m;
        break;
      } catch (err) {
        lastErr = err;
        const rawMsg = String(err?.message || err);
        // Stop immediately on invalid API key or billing depletion
        if (rawMsg.includes('API_KEY_INVALID') || rawMsg.includes('401') || isBillingOrPrepaymentError(rawMsg)) {
          throw err;
        }
        // Only try alternate model on quota/rate-limit/model errors
        if (i === modelsToTry.length - 1) {
          throw err;
        }
      }
    }

    if (!created) {
      throw lastErr || new Error('Could not create custom voice.');
    }

    const previewBlob = created?.sample_audio?.data
      ? base64ToWavBlob(created.sample_audio.data, created.sample_audio.mime_type || 'audio/wav')
      : null;

    return {
      voice: {
        id: created.id,
        displayName: created.display_name || cleanName,
        gender: (created.gender || gender || 'male').toLowerCase(),
        ageGroup: ageGroup || inferAgeGroupFromText(`${cleanName} ${cleanPrompt}`),
        trait: 'Designed',
        bestFor: cleanPrompt,
        isCustom: true,
      },
      previewBlob,
      usedModel,
    };
  } catch (err) {
    throw new Error(friendlyApiError(err));
  }
}

export async function listCustomStudioVoices(apiKey) {
  try {
    const ai = createClient(apiKey, 'v1beta');
    const res = await ai.voices.list({
      type: ['prompted', 'replicated'],
      page_size: 100,
    });
    return (res.voices || []).map((v) => {
      const desc = v.description || `${v.language_code || ''} ${v.gender || ''}`.trim() || 'Custom AI Studio voice';
      return {
        id: v.id,
        displayName: v.display_name || v.id,
        gender: (v.gender || '').toLowerCase() || 'neutral',
        ageGroup: inferAgeGroupFromText(`${v.display_name || ''} ${desc}`),
        trait: v.type === 'replicated' ? 'Replicated' : 'Designed',
        bestFor: desc,
        isCustom: true,
      };
    });
  } catch (err) {
    throw new Error(friendlyApiError(err));
  }
}

/**
 * Fetches Google's Extended Prebuilt Voice Library (hundreds of additional voices with pitch/persona metadata)
 * filterable by gender, pitch ('high' | 'medium' | 'low'), and keyword search.
 */
export async function listExtendedPrebuiltVoices(
  apiKey,
  { gender = '', pitch = '', search = '' } = {}
) {
  try {
    const ai = createClient(apiKey, 'v1beta');
    const params = {
      type: ['prebuilt'],
      page_size: 100,
    };
    if (gender === 'male' || gender === 'female') {
      params.gender = [gender];
    }
    if (pitch === 'high' || pitch === 'medium' || pitch === 'low') {
      params.pitch = [pitch];
    }
    if (search && String(search).trim()) {
      params.search = String(search).trim();
    }

    const res = await ai.voices.list(params);
    const coreIds = new Set(PREBUILT_VOICES.map((v) => v.id.toLowerCase()));

    return (res.voices || [])
      .filter((v) => v?.id && !coreIds.has(String(v.id).toLowerCase()))
      .map((v) => {
        const pitchVal = String(v.pitch || '').toLowerCase();
        const desc =
          v.description ||
          [v.persona, v.accent, v.context].filter(Boolean).join(' · ') ||
          'Extended Library voice';
        const ageGuess = inferAgeGroupFromText(
          `${v.display_name || ''} ${v.persona || ''} ${desc}`
        );
        return {
          id: v.id,
          displayName: v.display_name || v.id,
          gender: (v.gender || '').toLowerCase() || 'neutral',
          pitch: pitchVal || 'medium',
          ageGroup:
            ageGuess !== 'adult'
              ? ageGuess
              : pitchVal === 'high'
                ? 'teen'
                : 'adult',
          trait: pitchVal ? `Pitch: ${pitchVal}` : 'Library',
          bestFor: desc,
          isCustom: true,
          isExtendedPrebuilt: true,
        };
      });
  } catch (err) {
    throw new Error(friendlyApiError(err));
  }
}
