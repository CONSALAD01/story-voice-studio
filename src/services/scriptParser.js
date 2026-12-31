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

/**
 * Offline Quick-Split fallback for scripts written as:
 *   Scene 1: Title
 *   Speaker: Line of dialogue
 * Works instantly without using any API tokens.
 */
export function quickSplitRawScript(rawText, voiceVault = {}) {
  const linesRaw = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const scenes = [];
  const cast = {};
  let speakerIdx = 0;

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

  for (const row of linesRaw) {
    const sceneHeader = row.match(/^(?:#{1,3}\s*)?(?:\[)?(?:Scene|ឈុត|Act|Part)\s*(\d+)?[:.\-\s]*(.*?)(?:\])?$/i);
    if (sceneHeader && row.length < 90 && !row.includes('?')) {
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
        title: 'Scene 1',
        mood: '',
        lines: [],
      };
      scenes.push(currentScene);
    }

    const dialogueMatch = row.match(/^([^:：]{1,28})[:：]\s*(.+)$/);
    let speaker = 'Narrator';
    let text = row;
    if (dialogueMatch) {
      speaker = ensureSpeaker(dialogueMatch[1].replace(/[*[\]]/g, '').trim());
      text = dialogueMatch[2].trim();
    } else {
      speaker = ensureSpeaker('Narrator');
    }

    currentScene.lines.push({
      id: makeId('ln'),
      speaker,
      text,
      style: 'natural, expressive storytelling voice',
      pauseAfterMs: 300,
      takeCount: 0,
      durationSec: 0,
      hasAudio: false,
    });
  }

  return {
    projectTitle: scenes[0]?.title ? `${scenes[0].title}` : 'Quick Split Script',
    scenes: scenes.filter((s) => s.lines.length > 0),
    cast,
  };
}
