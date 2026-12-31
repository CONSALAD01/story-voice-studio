import JSZip from 'jszip';
import { PREBUILT_VOICES } from '../data/voices';

export function makeId(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

const DEFAULT_VOICE_CYCLE = ['Aoede', 'Puck', 'Kore', 'Charon', 'Leda', 'Orus', 'Sulafat', 'Fenrir'];

function pickFallbackVoice(speakerName, index, voiceVault = {}) {
  const key = String(speakerName || '').trim().toLowerCase();
  if (key && voiceVault[key]?.voice) {
    return voiceVault[key].voice;
  }
  return DEFAULT_VOICE_CYCLE[index % DEFAULT_VOICE_CYCLE.length];
}

function isValidPrebuiltOrCustomVoice(v) {
  if (!v || typeof v !== 'string') return false;
  if (v.startsWith('voice_') || v.startsWith('voicekey_')) return true;
  return PREBUILT_VOICES.some((p) => p.id.toLowerCase() === v.toLowerCase());
}

function normalizeVoiceId(v, fallback) {
  if (!v || typeof v !== 'string') return fallback;
  if (v.startsWith('voice_') || v.startsWith('voicekey_')) return v;
  const match = PREBUILT_VOICES.find((p) => p.id.toLowerCase() === v.toLowerCase());
  return match ? match.id : fallback;
}

function tryParseEmbeddedJson(rawText) {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) return null;

  // 1. Direct JSON
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      return JSON.parse(trimmed);
    } catch {
      // fall through to fenced/braced extraction
    }
  }

  // 2. Markdown ```json ... ``` code block (common when copying directly from Gemini Pro)
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch?.[1]) {
    try {
      return JSON.parse(fenceMatch[1].trim());
    } catch {
      // fall through
    }
  }

  // 3. Outermost { ... } JSON object inside prose
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    try {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Inspects pasted/uploaded text (including raw Gemini Pro markdown replies)
 * to determine if it contains valid workflow JSON and counts ready scenes/lines.
 */
export function detectJsonScript(rawText) {
  const parsed = tryParseEmbeddedJson(rawText);
  if (!parsed || typeof parsed !== 'object') {
    return null;
  }
  try {
    const extracted = extractScenesFromJson(parsed);
    if (extracted && extracted.scenes.length > 0) {
      const totalLines = extracted.scenes.reduce((acc, s) => acc + s.lines.length, 0);
      if (totalLines > 0) {
        return {
          parsed,
          projectTitle: extracted.projectTitle,
          contentMode: extracted.contentMode,
          sceneCount: extracted.scenes.length,
          lineCount: totalLines,
        };
      }
    }
    return { parsed, sceneCount: 0, lineCount: 0, rawJsonOnly: true };
  } catch {
    return null;
  }
}

/**
 * Extracts structured scenes & spoken lines from a wide variety of JSON schemas:
 * - Story Voice Studio backups
 * - Storytelling AI Anime / Micro Drama / Education / Academy JSON exports
 * - Generic storyboard / shots / dialogue / script JSON arrays
 */
export function extractScenesFromJson(data, voiceVault = {}) {
  const speakerVoiceMap = {};
  let speakerIdx = 0;

  const ensureSpeaker = (rawSpeaker, suggestedVoice) => {
    const name = String(rawSpeaker || 'Narrator').trim() || 'Narrator';
    if (!speakerVoiceMap[name]) {
      const fallback = pickFallbackVoice(name, speakerIdx++, voiceVault);
      speakerVoiceMap[name] = {
        name,
        role: '',
        voice: isValidPrebuiltOrCustomVoice(suggestedVoice)
          ? normalizeVoiceId(suggestedVoice, fallback)
          : fallback,
      };
    } else if (suggestedVoice && isValidPrebuiltOrCustomVoice(suggestedVoice)) {
      speakerVoiceMap[name].voice = normalizeVoiceId(suggestedVoice, speakerVoiceMap[name].voice);
    }
    return name;
  };

  // Pre-seed cast if provided
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    const castList = data.cast || data.speakers || data.characters;
    if (Array.isArray(castList)) {
      castList.forEach((c) => {
        if (c && typeof c === 'object') {
          const nm = ensureSpeaker(c.name || c.speaker || c.character, c.voice || c.suggestedVoice);
          if (c.role || c.description) speakerVoiceMap[nm].role = c.role || c.description;
        }
      });
    } else if (castList && typeof castList === 'object') {
      Object.entries(castList).forEach(([nm, cfg]) => {
        const name = ensureSpeaker(nm, typeof cfg === 'string' ? cfg : cfg?.voice);
        if (cfg && typeof cfg === 'object' && cfg.role) {
          speakerVoiceMap[name].role = cfg.role;
        }
      });
    }
  }

  const projectTitle =
    (!Array.isArray(data) && (data?.projectTitle || data?.title || data?.episode_title || data?.name)) ||
    'Imported Workflow Script';
  const contentMode =
    (!Array.isArray(data) && (data?.contentMode || data?.mode || data?.genre)) || null;

  const rawScenes = Array.isArray(data)
    ? data
    : data?.scenes || data?.storyboard || data?.shots || data?.beats || data?.segments || data?.script || data?.lines || [];

  const scenes = [];

  const makeLine = (item, defaultSpeaker = 'Narrator') => {
    if (typeof item === 'string') {
      const spk = ensureSpeaker(defaultSpeaker);
      return {
        id: makeId('ln'),
        speaker: spk,
        text: item.trim(),
        style: 'natural, clear expressive delivery',
        pauseAfterMs: 300,
        takeCount: 0,
        durationSec: 0,
        hasAudio: false,
      };
    }
    const text =
      item.text ||
      item.dialogue ||
      item.narration ||
      item.voiceover ||
      item.voice_over ||
      item.vo_text ||
      item.spoken_text ||
      item.line ||
      item.speech ||
      item.script ||
      '';
    if (!text || typeof text !== 'string' || !text.trim()) return null;

    const spk = ensureSpeaker(
      item.speaker || item.character || item.role || item.voice_name || defaultSpeaker,
      item.voice || item.suggestedVoice
    );
    const style =
      item.style ||
      item.tone ||
      item.emotion ||
      item.direction ||
      item.voice_direction ||
      item.delivery ||
      'natural, expressive delivery matching the scene';

    return {
      id: item.id || makeId('ln'),
      speaker: spk,
      text: text.trim(),
      style: String(style).trim(),
      pauseAfterMs: Number(item.pauseAfterMs || item.pause_ms || 300),
      takeCount: 0,
      durationSec: 0,
      hasAudio: false,
    };
  };

  if (Array.isArray(rawScenes)) {
    // Check if top-level array is already flat lines instead of scenes
    const looksLikeFlatLines =
      rawScenes.length > 0 &&
      rawScenes.every(
        (x) =>
          x &&
          typeof x === 'object' &&
          !Array.isArray(x.lines) &&
          !Array.isArray(x.dialogue) &&
          !Array.isArray(x.shots) &&
          (typeof x.text === 'string' ||
            typeof x.dialogue === 'string' ||
            typeof x.narration === 'string' ||
            typeof x.voiceover === 'string' ||
            typeof x.spoken_text === 'string' ||
            typeof x.line === 'string')
      );

    if (looksLikeFlatLines) {
      // Group by sceneNumber/scene if present, otherwise Scene 1
      const grouped = new Map();
      rawScenes.forEach((item, idx) => {
        const sNum = item.sceneNumber || item.scene_number || item.scene || 1;
        const sTitle = item.sceneTitle || item.scene_title || `Scene ${sNum}`;
        const key = `${sNum}::${sTitle}`;
        if (!grouped.has(key)) {
          grouped.set(key, {
            id: makeId('sc'),
            sceneNumber: Number(sNum) || grouped.size + 1,
            title: String(sTitle),
            mood: item.mood || '',
            lines: [],
          });
        }
        const ln = makeLine(item, idx === 0 ? 'Narrator' : 'Speaker');
        if (ln) grouped.get(key).lines.push(ln);
      });
      scenes.push(...grouped.values());
    } else {
      rawScenes.forEach((sc, idx) => {
        if (!sc || typeof sc !== 'object') return;
        const nested = sc.lines || sc.dialogue || sc.dialogues || sc.shots || sc.beats || sc.utterances;
        const sceneObj = {
          id: sc.id || makeId('sc'),
          sceneNumber: Number(sc.sceneNumber || sc.scene_number || sc.number || idx + 1),
          title: String(sc.sceneTitle || sc.scene_title || sc.title || sc.name || sc.location || `Scene ${idx + 1}`),
          mood: String(sc.mood || sc.atmosphere || ''),
          lines: [],
        };

        if (Array.isArray(nested)) {
          nested.forEach((item) => {
            const ln = makeLine(item);
            if (ln) sceneObj.lines.push(ln);
          });
        } else {
          // Single-narration scene object (e.g., Storytelling AI scene with narration + dialogue fields)
          if (typeof sc.narration === 'string' && sc.narration.trim()) {
            const ln = makeLine({ speaker: 'Narrator', text: sc.narration, style: sc.narration_style || sc.mood });
            if (ln) sceneObj.lines.push(ln);
          }
          if (typeof sc.voiceover === 'string' && sc.voiceover.trim()) {
            const ln = makeLine({ speaker: sc.speaker || 'Narrator', text: sc.voiceover, style: sc.tone || sc.style });
            if (ln) sceneObj.lines.push(ln);
          }
          if (typeof sc.dialogue === 'string' && sc.dialogue.trim()) {
            const ln = makeLine({ speaker: sc.speaker || sc.character || 'Speaker', text: sc.dialogue, style: sc.tone || sc.style });
            if (ln) sceneObj.lines.push(ln);
          }
          if (typeof sc.text === 'string' && sc.text.trim()) {
            const ln = makeLine(sc);
            if (ln) sceneObj.lines.push(ln);
          }
        }

        if (sceneObj.lines.length > 0) {
          scenes.push(sceneObj);
        }
      });
    }
  }

  return {
    projectTitle,
    contentMode,
    scenes,
    cast: speakerVoiceMap,
  };
}

const MODE_DEFAULT_STYLES = {
  anime: 'expressive anime narration and character acting, clear diction',
  drama: 'natural, expressive storytelling voice with vivid emotional pacing',
  education: 'clear, warm, engaging documentary and educational narration',
  language: 'patient, clear, articulate language teacher voice',
};

function isScriptMetadataLine(line) {
  const s = String(line || '').trim();
  if (!s) return true;
  // Uppercase document banner e.g. "SCRIPT / VOICEOVER • CASUAL HORROR STORYTELLING"
  if (/^(?:SCRIPT|VOICEOVER|SCREENPLAY|EPISODE\s+SCRIPT|STORY\s+SCRIPT)\b/i.test(s) && s.length < 110 && !/[។!?]/.test(s)) {
    return true;
  }
  // Pipe-separated metadata line e.g. "ទីតាំង៖ ... | ប្រធានបទ៖ ... | ស្ទីល៖ ..."
  if (s.includes('|') && (s.match(/[:：៖]/g) || []).length >= 2 && s.length < 240) {
    return true;
  }
  // Divider lines
  if (/^[-_=*•·\s]{3,}$/.test(s)) {
    return true;
  }
  return false;
}

function extractTitleFromLine(line) {
  const s = String(line || '').trim();
  const m = s.match(/^(?:រឿង|ចំណងជើង|Title|Episode)\s*[:：៖]\s*(.+)$/i);
  if (m && m[1]?.trim() && m[1].trim().length <= 120) {
    return m[1].trim();
  }
  return '';
}

function stripLeadingBullet(line) {
  return String(line || '')
    .replace(/^[•▪▸▹◦●○\-–—]+\s*/, '')
    .trim();
}

/**
 * Extracts clean text paragraphs from a Microsoft Word (.docx) file directly in the browser using JSZip.
 */
export async function extractDocxText(arrayBuffer) {
  const zip = await JSZip.loadAsync(arrayBuffer);
  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new Error('Invalid .docx file (missing word/document.xml).');
  }

  const xmlText = await docFile.async('text');
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlText, 'application/xml');
  const parseError = xmlDoc.getElementsByTagName('parsererror')[0];
  if (parseError) {
    throw new Error('Could not parse .docx document XML.');
  }

  const WORD_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const pNodes = Array.from(xmlDoc.getElementsByTagNameNS(WORD_NS, 'p'));
  const paragraphs = [];

  for (const p of pNodes) {
    let buf = '';
    const walker = (node) => {
      for (const child of node.childNodes || []) {
        const local = child.localName || child.nodeName?.split(':').pop();
        if (local === 't') {
          buf += child.textContent || '';
        } else if (local === 'tab') {
          buf += ' ';
        } else if (local === 'br' || local === 'cr') {
          buf += '\n';
        } else if (child.childNodes && child.childNodes.length > 0) {
          walker(child);
        }
      }
    };
    walker(p);

    const cleaned = buf
      .split('\n')
      .map((part) => part.replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .join('\n');

    if (cleaned) {
      paragraphs.push(cleaned);
    }
  }

  let detectedTitle = '';
  for (const p of paragraphs.slice(0, 5)) {
    const title = extractTitleFromLine(p);
    if (title) {
      detectedTitle = title;
      break;
    }
  }

  return {
    text: paragraphs.join('\n\n'),
    detectedTitle,
    paragraphCount: paragraphs.length,
  };
}

/**
 * Packs consecutive lines by the same speaker into balanced 3-4 minute blocks (~1,800-2,300 chars)
 * so a full 10-minute story uses only ~3-4 TTS requests instead of 30-45 (ideal for Free Tier).
 */
export function packScenesIntoEpisodeBlocks(scenes, { maxCharsPerBlock = 2200 } = {}) {
  const flatItems = [];
  for (const sc of scenes || []) {
    for (const ln of sc.lines || []) {
      const txt = String(ln.text || '').trim();
      if (!txt) continue;
      flatItems.push({
        sceneNumber: sc.sceneNumber,
        sceneTitle: sc.title,
        mood: sc.mood || '',
        line: ln,
      });
    }
  }

  if (flatItems.length <= 1) return scenes;

  // Group into contiguous runs of the same speaker first
  const speakerRuns = [];
  for (const item of flatItems) {
    const lastRun = speakerRuns[speakerRuns.length - 1];
    if (lastRun && lastRun.speaker === item.line.speaker) {
      lastRun.items.push(item);
    } else {
      speakerRuns.push({
        speaker: item.line.speaker,
        items: [item],
      });
    }
  }

  const packedLines = [];

  for (const run of speakerRuns) {
    const runTotalChars = run.items.reduce((acc, it) => acc + it.line.text.length, 0);
    // Compute a balanced block size so e.g. 7,500 chars becomes 4 even ~1,900-char blocks instead of 3 big + 1 tiny
    const targetBlocks = Math.max(1, Math.ceil(runTotalChars / maxCharsPerBlock));
    const balancedLimit = Math.min(
      2600,
      Math.max(900, Math.ceil(runTotalChars / targetBlocks) + 180)
    );

    let bufferTexts = [];
    let bufferLen = 0;
    let firstItem = null;

    const flushBuffer = () => {
      if (!bufferTexts.length || !firstItem) return;
      packedLines.push({
        sceneTitle: firstItem.sceneTitle,
        mood: firstItem.mood,
        line: {
          ...firstItem.line,
          id: makeId('ln'),
          text: bufferTexts.join('\n\n'),
          pauseAfterMs: Math.max(450, Number(firstItem.line.pauseAfterMs) || 450),
          takeCount: 0,
          durationSec: 0,
          hasAudio: false,
        },
      });
      bufferTexts = [];
      bufferLen = 0;
      firstItem = null;
    };

    for (const item of run.items) {
      const txt = item.line.text.trim();
      const nextLen = bufferLen + (bufferLen > 0 ? 2 : 0) + txt.length;
      if (bufferTexts.length > 0 && nextLen > balancedLimit) {
        flushBuffer();
      }
      if (!firstItem) firstItem = item;
      bufferTexts.push(txt);
      bufferLen += (bufferLen > 0 ? 2 : 0) + txt.length;
    }
    flushBuffer();

    // Avoid a tiny orphan last block (e.g. final 140-char closing paragraph) when it fits safely in the previous block
    if (packedLines.length >= 2) {
      const last = packedLines[packedLines.length - 1];
      const prev = packedLines[packedLines.length - 2];
      if (
        last.line.speaker === prev.line.speaker &&
        last.line.text.length < 500 &&
        prev.line.text.length + 2 + last.line.text.length <= 2700
      ) {
        prev.line.text = `${prev.line.text}\n\n${last.line.text}`;
        packedLines.pop();
      }
    }
  }

  // If everything belongs to 1 single narrator (e.g. storytelling/horror/education), label cleanly as Part 1..N
  const uniqueSpeakers = new Set(packedLines.map((p) => p.line.speaker));
  if (uniqueSpeakers.size === 1 && packedLines.length > 1) {
    return packedLines.map((item, idx) => ({
      id: makeId('sc'),
      sceneNumber: idx + 1,
      title: `Part ${idx + 1} / ${packedLines.length}`,
      mood: item.mood || '',
      lines: [item.line],
    }));
  }

  return [
    {
      id: makeId('sc'),
      sceneNumber: 1,
      title: scenes[0]?.title || 'Packed Episode',
      mood: scenes[0]?.mood || '',
      lines: packedLines.map((p) => p.line),
    },
  ];
}

/**
 * Estimates how many episode blocks a raw script will pack into when Quota Saver is ON.
 */
export function estimatePackedBlockCount(rawText, maxCharsPerBlock = 2200) {
  const cleanedLines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !isScriptMetadataLine(l) && !extractTitleFromLine(l));
  const totalChars = cleanedLines.reduce((acc, l) => acc + l.length, 0);
  if (totalChars === 0) return 0;
  return Math.max(1, Math.ceil(totalChars / maxCharsPerBlock));
}

/**
 * Offline Quick-Split fallback for scripts written as:
 *   Scene 1: Title
 *   Speaker: Line of dialogue
 *   or plain multi-paragraph Khmer/English storytelling scripts (.docx / .txt).
 * Works instantly without using any API tokens, and auto-packs into 3-4 blocks when quotaSaver is ON.
 */
export function quickSplitRawScript(
  rawText,
  voiceVault = {},
  { quotaSaver = false, contentMode = 'drama' } = {}
) {
  const linesRaw = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const scenes = [];
  const cast = {};
  let speakerIdx = 0;
  let detectedTitle = '';
  const defaultStyle = MODE_DEFAULT_STYLES[contentMode] || MODE_DEFAULT_STYLES.drama;

  const ensureSpeaker = (name) => {
    const clean = name.trim() || 'Narrator';
    if (!cast[clean]) {
      cast[clean] = {
        name: clean,
        role: '',
        voice: pickFallbackVoice(clean, speakerIdx++, voiceVault),
      };
    }
    return clean;
  };

  let currentScene = null;

  for (const rawRow of linesRaw) {
    if (isScriptMetadataLine(rawRow)) {
      continue;
    }

    const titleHit = extractTitleFromLine(rawRow);
    if (titleHit && !detectedTitle && scenes.length === 0) {
      detectedTitle = titleHit;
      continue;
    }

    const row = stripLeadingBullet(rawRow);
    if (!row) continue;

    const sceneHeader = row.match(/^(?:#{1,3}\s*)?(?:\[)?(?:Scene|ឈុត|Act|Part|វគ្គ)\s*(\d+)?[:：៖.\-\s]*(.*?)(?:\])?$/i);
    if (sceneHeader && row.length < 90 && !row.includes('?') && !row.includes('«')) {
      currentScene = {
        id: makeId('sc'),
        sceneNumber: Number(sceneHeader[1]) || scenes.length + 1,
        title: sceneHeader[2]?.trim() || `Scene ${scenes.length + 1}`,
        mood: '',
        lines: [],
      };
      scenes.push(currentScene);
      continue;
    }

    if (!currentScene) {
      currentScene = {
        id: makeId('sc'),
        sceneNumber: 1,
        title: detectedTitle || 'Scene 1',
        mood: '',
        lines: [],
      };
      scenes.push(currentScene);
    }

    // Match explicit "Speaker: dialogue" only when the prefix is a genuine short name (not a narrative sentence)
    const dialogueMatch = row.match(/^([^:：៖]{1,22})[:：]\s*(.+)$/);
    let speaker = 'Narrator';
    let text = row;
    if (dialogueMatch) {
      const candidate = dialogueMatch[1].replace(/[*[\]()]/g, '').trim();
      const wordCount = candidate.split(/\s+/).filter(Boolean).length;
      const hasSentencePunct = /[«»"'.!?។,]/.test(candidate);
      if (candidate && wordCount <= 3 && !hasSentencePunct) {
        speaker = ensureSpeaker(candidate);
        text = dialogueMatch[2].trim();
      } else {
        speaker = ensureSpeaker('Narrator');
      }
    } else {
      speaker = ensureSpeaker('Narrator');
    }

    currentScene.lines.push({
      id: makeId('ln'),
      speaker,
      text,
      style: defaultStyle,
      pauseAfterMs: 300,
      takeCount: 0,
      durationSec: 0,
      hasAudio: false,
    });
  }

  let validScenes = scenes.filter((s) => s.lines.length > 0);
  if (quotaSaver && validScenes.length > 0) {
    validScenes = packScenesIntoEpisodeBlocks(validScenes);
  }

  return {
    projectTitle: detectedTitle || (validScenes[0]?.title ? `${validScenes[0].title}` : 'Quick Split Script'),
    scenes: validScenes,
    cast,
  };
}
