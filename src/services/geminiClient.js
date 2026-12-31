import { GoogleGenAI } from '@google/genai';
import { CONTENT_MODES, PREBUILT_VOICES } from '../data/voices';
import { base64ToWavBlob, getWavDurationSec } from './wavUtils';
import { makeId } from './scriptParser';

const DIRECTOR_MODEL = 'gemini-helium';

function createClient(apiKey) {
  const key = String(apiKey || '').trim();
  if (!key) {
    throw new Error('Please add your Google AI Studio API Key in Settings first.');
  }
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: { apiVersion: 'v1beta' },
  });
}

function friendlyApiError(err) {
  const msg = err?.message || String(err);
  if (msg.includes('API_KEY_INVALID') || msg.includes('401') || msg.includes('403')) {
    return 'Invalid or restricted API key. Please check your key in Google AI Studio.';
  }
  if (msg.includes('429') || msg.toLowerCase().includes('quota') || msg.toLowerCase().includes('rate')) {
    return 'Rate limit or quota reached. Wait a few seconds and try again, or switch to Flash-Lite TTS.';
  }
  return msg;
}

export async function testApiKey(apiKey) {
  try {
    const ai = createClient(apiKey);
    const interaction = await ai.interactions.create({
      model: DIRECTOR_MODEL,
      input: 'Reply with only the word OK.',
      store: false,
    });
    return { ok: true, reply: interaction.output_text?.trim() || 'OK' };
  } catch (err) {
    return { ok: false, error: friendlyApiError(err) };
  }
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
                    'Concise English acting/tone instruction for Gemini TTS speech_metadata.style (e.g. "warm and encouraging, speaking slowly and clearly").',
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
 * Uses Gemini Helium to break any raw story, screenplay, lesson, or workflow JSON
 * into clean scene-by-scene TTS lines with character casting, style directions, and vocal tags.
 */
export async function directScriptWithAI({
  apiKey,
  rawInput,
  contentMode = 'anime',
  languageMode = 'auto',
  voiceVault = {},
}) {
  try {
    const ai = createClient(apiKey);
    const modeObj = CONTENT_MODES.find((m) => m.id === contentMode) || CONTENT_MODES[0];

    const allowedVoicesList = PREBUILT_VOICES.map((v) => `${v.id} (${v.trait}: ${v.bestFor})`).join('\n');
    const vaultSummary = Object.entries(voiceVault)
      .map(([k, v]) => `- ${v.name || k}: use voice "${v.voice}"`)
      .join('\n');

    const languageRule =
      languageMode === 'km'
        ? 'Keep all spoken lines in natural Khmer script (ភាសាខ្មែរ). Do not translate Khmer to English.'
        : languageMode === 'en'
          ? 'Keep all spoken lines in natural English.'
          : languageMode === 'km-en'
            ? 'Preserve bilingual Khmer + English code-switching cleanly as written.'
            : 'Automatically preserve the EXACT language(s) of the input script (including Khmer, English, or bilingual). Never translate away from the original language.';

    const systemPrompt = `You are an expert Voice Director preparing a production-ready TTS script for Google Gemini 3.8 TTS.

CONTENT MODE: ${modeObj.label}
DIRECTION STYLE: ${modeObj.directorPrompt}

LANGUAGE RULE:
${languageRule}

CRITICAL RULES FOR GEMINI 3.8 TTS:
1. Break the input into clear scenes and bite-sized spoken lines (ideally 1–3 sentences per line so the creator can easily listen, edit, and re-roll individual lines).
2. If the input is a JSON from an AI video/storytelling workflow, extract all spoken narration & dialogue accurately and ignore visual-only camera prompts unless needed to infer emotion/style.
3. Put sustained tone, emotion, speed, and acting directions ONLY in "style" (always written in concise English).
4. Put ONLY the exact words to be spoken in "text" (NEVER put speaker names or stage directions like "(angrily)" in "text").
5. Sparingly add official English inline vocal tags inside "text" ONLY where emotionally authentic: <short pause>, <long pause>, <sigh>, <laugh>, <chuckle>, <gasp>, <breath>, <whispers>, <cry>, <giggle>. Even for Khmer scripts, keep inline tags in English angle brackets.
6. Choose the best matching "suggestedVoice" for each character from this exact list:
${allowedVoicesList}
${vaultSummary ? `\nRECURRING CHARACTER VOICE VAULT (prefer these voices if the same character appears):\n${vaultSummary}` : ''}`;

    const interaction = await ai.interactions.create({
      model: DIRECTOR_MODEL,
      system_instruction: systemPrompt,
      input: `Direct and split the following script into scenes and TTS lines:\n\n${rawInput}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: DIRECTOR_JSON_SCHEMA,
      },
    });

    const rawJson = interaction.output_text;
    if (!rawJson) {
      throw new Error('AI Director returned an empty response. Please try again.');
    }

    const parsed = JSON.parse(rawJson);

    // Build normalized cast map, honoring Voice Vault overrides when names match
    const castMap = {};
    const validIds = new Set(PREBUILT_VOICES.map((v) => v.id));

    (parsed.cast || []).forEach((c) => {
      const name = String(c.name || 'Narrator').trim() || 'Narrator';
      const vaultMatch = voiceVault[name.toLowerCase()];
      const chosenVoice = vaultMatch?.voice
        ? vaultMatch.voice
        : validIds.has(c.suggestedVoice)
          ? c.suggestedVoice
          : 'Aoede';

      castMap[name] = {
        name,
        role: c.role || '',
        voice: chosenVoice,
      };
    });

    const scenes = (parsed.scenes || []).map((sc, idx) => ({
      id: makeId('sc'),
      sceneNumber: Number(sc.sceneNumber) || idx + 1,
      title: String(sc.sceneTitle || `Scene ${idx + 1}`).trim(),
      mood: String(sc.mood || '').trim(),
      lines: (sc.lines || []).map((ln) => {
        const spk = String(ln.speaker || 'Narrator').trim() || 'Narrator';
        if (!castMap[spk]) {
          castMap[spk] = { name: spk, role: '', voice: 'Aoede' };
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

    return {
      projectTitle: parsed.projectTitle || 'Directed Story',
      detectedLanguage: parsed.detectedLanguage || '',
      cast: castMap,
      scenes: scenes.filter((s) => s.lines.length > 0),
    };
  } catch (err) {
    throw new Error(friendlyApiError(err));
  }
}

/**
 * Generates expressive WAV audio for one script line using Gemini 3.8 TTS
 * (gemini-3.8-flash-tts or gemini-3.8-flash-lite-tts).
 */
export async function synthesizeLine({
  apiKey,
  model = 'gemini-3.8-flash-tts',
  text,
  voice = 'Kore',
  style = '',
}) {
  try {
    const ai = createClient(apiKey);
    const cleanText = String(text || '').trim();
    if (!cleanText) {
      throw new Error('Line text is empty.');
    }

    const contentBlock = {
      type: 'text',
      text: cleanText,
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

    const blob = base64ToWavBlob(audio.data, audio.mime_type || 'audio/wav');
    const durationSec = await getWavDurationSec(blob);
    return { blob, durationSec };
  } catch (err) {
    throw new Error(friendlyApiError(err));
  }
}

/**
 * Fetches custom voices (Voice Design / Voice Replication) saved in the user's AI Studio project.
 */
export async function listCustomStudioVoices(apiKey) {
  try {
    const ai = createClient(apiKey);
    const res = await ai.voices.list({
      type: ['prompted', 'replicated'],
      page_size: 100,
    });
    return (res.voices || []).map((v) => ({
      id: v.id,
      displayName: v.display_name || v.id,
      trait: v.type === 'replicated' ? 'Replicated' : 'Designed',
      bestFor: v.description || `${v.language_code || ''} ${v.gender || ''}`.trim() || 'Custom AI Studio voice',
      isCustom: true,
    }));
  } catch (err) {
    throw new Error(friendlyApiError(err));
  }
}
