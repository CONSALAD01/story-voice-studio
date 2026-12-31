export const TTS_MODELS = [
  {
    id: 'gemini-3.8-flash-tts',
    label: 'Gemini 3.8 Flash TTS',
    badge: 'Best Acting',
    badgeKm: 'សម្ដែងល្អបំផុត',
    desc: 'Highest voice quality, strong emotions & accents. Best for Anime & Short Drama.',
    descKm: 'គុណភាពសំឡេងខ្ពស់ អារម្មណ៍ខ្លាំង សមនឹង Anime និង Short Drama។',
  },
  {
    id: 'gemini-3.8-flash-lite-tts',
    label: 'Gemini 3.8 Flash-Lite TTS',
    badge: 'Fast & Low Cost',
    badgeKm: 'លឿន និងសន្សំសំចៃ',
    desc: 'Fast, crisp, and affordable for bulk scenes. Best for Education & Language lessons.',
    descKm: 'លឿន ច្បាស់ និងសន្សំសំចៃ សមនឹង Education និងបង្រៀនភាសា។',
  },
];

export const CONTENT_MODES = [
  {
    id: 'anime',
    label: 'Anime',
    labelKm: 'Anime',
    defaultModel: 'gemini-3.8-flash-tts',
    hint: 'Expressive character acting, dramatic beats, gasps & battle energy',
    hintKm: 'សម្ដែងតួអង្គរស់រវើក ឈុតរំភើប និងដង្ហើមអារម្មណ៍ខ្លាំង',
    directorPrompt:
      'Direct as a cinematic 2D Anime voice director. Give each character distinct energy, emotional contrast, and well-placed inline vocal tags (<gasp>, <sigh>, <laugh>, <breath>, <short pause>) only where natural. Keep narration atmospheric and dialogue punchy.',
  },
  {
    id: 'drama',
    label: 'Short Drama',
    labelKm: 'Short Drama',
    defaultModel: 'gemini-3.8-flash-tts',
    hint: 'Natural cinematic acting, emotional tension, whispers & realistic pauses',
    hintKm: 'ការសម្ដែងបែបភាពយន្តធម្មជាតិ ខ្សឹប ទឹកភ្នែក និងឈប់ដកដង្ហើម',
    directorPrompt:
      'Direct as a live-action Short Drama voice director. Focus on grounded, intimate, emotionally authentic delivery (soft tension, subtle pauses, heartbreak, sarcasm, or quiet anger). Avoid over-the-top cartoon acting.',
  },
  {
    id: 'education',
    label: 'Education',
    labelKm: 'អប់រំ / ចំណេះដឹង',
    defaultModel: 'gemini-3.8-flash-tts',
    hint: 'Clear documentary storytelling, curiosity hooks & steady pacing',
    hintKm: 'ពន្យល់ច្បាស់ៗ ទាក់ទាញការចង់ដឹង និងល្បឿនល្មមងាយស្តាប់',
    directorPrompt:
      'Direct as an engaging YouTube educational & documentary narrator. Break dense paragraphs into crisp, easy-to-follow spoken beats with curiosity hooks, gentle warmth, and brief <short pause> beats before key facts.',
  },
  {
    id: 'language',
    label: 'Language Teaching',
    labelKm: 'បង្រៀនភាសា',
    defaultModel: 'gemini-3.8-flash-tts',
    hint: 'Slow clear pronunciation, teacher/student roles & repeat pauses',
    hintKm: 'បញ្ចេញសំឡេងច្បាស់ យឺតល្មម មានគ្រូ/សិស្ស និងទុកចន្លោះអានតាម',
    directorPrompt:
      'Direct as a friendly Language Academy teacher. Always place Khmer explanations and English practice phrases into SEPARATE clean lines whenever possible so each language is pronounced with 100% native clarity. Place <long pause> or generous pauseAfterMs after phrases learners should repeat aloud.',
  },
];

export const LANGUAGE_MODES = [
  { id: 'auto', label: 'Auto-Detect', labelKm: 'ស្វ័យប្រវត្តិ (Auto)' },
  { id: 'km', label: 'Khmer (ខ្មែរ)', labelKm: 'ភាសាខ្មែរ (Khmer)' },
  { id: 'en', label: 'English', labelKm: 'ភាសាអង់គ្លេស (English)' },
  { id: 'km-en', label: 'Khmer + English', labelKm: 'ខ្មែរ + អង់គ្លេស (Bilingual)' },
];

export const STORY_GENRES = [
  {
    id: 'horror',
    label: 'Horror',
    labelKm: 'ភ័យរន្ធត់ (Horror)',
    styleHint: 'eerie, suspenseful horror tone with hushed tension and chills',
    keywords: ['ខ្មោច', 'ព្រឺក្បាល', 'ស្រមោលខ្មៅ', 'ភ័យ', 'គិរីរម្យ', 'ប្រកាច់', 'បន់ស្រន់', 'សំណែន', 'លង', 'horror', 'ghost', 'haunted', 'creepy', 'nightmare', 'scary', 'shadow'],
  },
  {
    id: 'mystery',
    label: 'Mystery',
    labelKm: 'អាថ៌កំបាំង (Mystery)',
    styleHint: 'intrigued, mysterious, investigative storytelling cadence',
    keywords: ['អាថ៌កំបាំង', 'សង្ស័យ', 'ចម្លែក', 'ការពិត', 'ស៊ើប', 'អីអត់', 'mystery', 'secret', 'clue', 'strange', 'investigate', 'hidden'],
  },
  {
    id: 'comedy',
    label: 'Comedy',
    labelKm: 'កំប្លែង (Comedy)',
    styleHint: 'playful, lively comedic timing with light amusement',
    keywords: ['កំប្លែង', 'សើច', 'លេងសើច', 'កូរ', 'ហាហា', 'comedy', 'funny', 'joke', 'hilarious', 'laugh', 'prank'],
  },
  {
    id: 'romance',
    label: 'Romance',
    labelKm: 'ស្នេហា (Romance)',
    styleHint: 'warm, tender, heartfelt romantic delivery',
    keywords: ['ស្នេហា', 'ស្រឡាញ់', 'បង', 'អូន', 'សន្យា', 'កាដូ', 'នឹក', 'romance', 'love', 'heart', 'kiss', 'sweetheart', 'crush'],
  },
  {
    id: 'sad',
    label: 'Sad / Emotional',
    labelKm: 'កម្សត់ (Sad)',
    styleHint: 'soft, poignant, deeply emotional and bittersweet delivery',
    keywords: ['កម្សត់', 'យំ', 'ទឹកភ្នែក', 'ឈឺចាប់', 'លាគ្នា', 'បាត់បង់', 'សោកសៅ', 'sad', 'cry', 'tears', 'heartbreak', 'goodbye', 'grief', 'tragic'],
  },
  {
    id: 'action',
    label: 'Action / Thriller',
    labelKm: 'ប្រយុទ្ធ (Action)',
    styleHint: 'urgent, dynamic, high-stakes action energy',
    keywords: ['ប្រយុទ្ធ', 'រត់', 'វាយ', 'ដាវ', 'គ្រោះថ្នាក់', 'សងសឹក', 'action', 'fight', 'battle', 'chase', 'attack', 'explosion', 'thriller'],
  },
  {
    id: 'documentary',
    label: 'Documentary / Facts',
    labelKm: 'ចំណេះដឹង (Facts)',
    styleHint: 'clear, authoritative, engaging documentary narration',
    keywords: ['ប្រវត្តិសាស្ត្រ', 'វិទ្យាសាស្ត្រ', 'ការពិត', 'មេរៀន', 'ចំណេះដឹង', 'ពិភពលោក', 'history', 'science', 'facts', 'explain', 'lesson', 'documentary'],
  },
  {
    id: 'fantasy',
    label: 'Fantasy / Sci-Fi',
    labelKm: 'ស្រមើស្រមៃ (Fantasy)',
    styleHint: 'cinematic, wondrous, imaginative storytelling voice',
    keywords: ['វេទមន្ត', 'នាគ', 'ពិភពផ្សេង', 'អនាគត', 'fantasy', 'magic', 'dragon', 'kingdom', 'galaxy', 'sci-fi', 'portal'],
  },
  {
    id: 'inspirational',
    label: 'Motivational',
    labelKm: 'លើកទឹកចិត្ត (Inspire)',
    styleHint: 'uplifting, sincere, encouraging and inspiring tone',
    keywords: ['លើកទឹកចិត្ត', 'ជោគជ័យ', 'ក្តីសុបិន', 'កុំបោះបង់', 'កម្លាំងចិត្ត', 'inspire', 'motivate', 'dream', 'success', 'never give up', 'hope'],
  },
];

export function detectGenresFromScript(rawText) {
  const text = String(rawText || '').toLowerCase();
  if (text.trim().length < 25) return [];

  const scored = STORY_GENRES.map((g) => {
    let hits = 0;
    for (const kw of g.keywords) {
      if (text.includes(kw.toLowerCase())) {
        hits += kw.length >= 4 ? 2 : 1;
      }
    }
    return { id: g.id, hits };
  })
    .filter((s) => s.hits >= 2)
    .sort((a, b) => b.hits - a.hits);

  return scored.slice(0, 3).map((s) => s.id);
}

export function buildGenreStyleHint(genreIds = []) {
  const list = (genreIds || [])
    .map((id) => STORY_GENRES.find((g) => g.id === id))
    .filter(Boolean);
  if (!list.length) return '';
  return list.map((g) => g.styleHint).join('; ');
}

export const AGE_CATEGORIES = [
  {
    id: 'kid',
    label: 'Kid (5–10)',
    labelKm: 'ក្មេង (5–10 ឆ្នាំ)',
    short: 'Kid',
    shortKm: 'ក្មេង',
    usesVoiceDesign: true,
  },
  {
    id: 'teen',
    label: 'Teenager (13–19)',
    labelKm: 'យុវវ័យ (13–19 ឆ្នាំ)',
    short: 'Teen',
    shortKm: 'យុវវ័យ',
    usesVoiceDesign: false,
  },
  {
    id: 'adult',
    label: 'Adult (20–50)',
    labelKm: 'ពេញវ័យ (20–50 ឆ្នាំ)',
    short: 'Adult',
    shortKm: 'ពេញវ័យ',
    usesVoiceDesign: false,
  },
  {
    id: 'elder',
    label: 'Elder (60–75)',
    labelKm: 'មនុស្សចាស់ (60–75 ឆ្នាំ)',
    short: 'Elder',
    shortKm: 'មនុស្សចាស់',
    usesVoiceDesign: true,
  },
];

export const VOICE_DESIGN_PRESETS = [
  {
    id: 'kid_male',
    ageGroup: 'kid',
    gender: 'male',
    displayName: 'Kid Boy (7 yrs)',
    labelKm: '♂ ក្មេងប្រុស (7 ឆ្នាំ)',
    prompt:
      'A cheerful, innocent 7-year-old boy with a bright, clear, natural child voice and curious energy.',
  },
  {
    id: 'kid_female',
    ageGroup: 'kid',
    gender: 'female',
    displayName: 'Kid Girl (7 yrs)',
    labelKm: '♀ ក្មេងស្រី (7 ឆ្នាំ)',
    prompt:
      'A sweet, lively 7-year-old girl with a clear, expressive, innocent young child voice.',
  },
  {
    id: 'teen_male',
    ageGroup: 'teen',
    gender: 'male',
    displayName: 'Teen Boy (16 yrs)',
    labelKm: '♂ យុវជន (16 ឆ្នាំ)',
    prompt:
      'An energetic 16-year-old teenage boy with a natural youthful voice, clear diction, and expressive emotion.',
  },
  {
    id: 'teen_female',
    ageGroup: 'teen',
    gender: 'female',
    displayName: 'Teen Girl (16 yrs)',
    labelKm: '♀ យុវតី (16 ឆ្នាំ)',
    prompt:
      'A bright, relatable 16-year-old teenage girl with a natural youthful voice and expressive storytelling tone.',
  },
  {
    id: 'adult_male',
    ageGroup: 'adult',
    gender: 'male',
    displayName: 'Mature Man (45 yrs)',
    labelKm: '♂ បុរសវ័យកណ្តាល (45 ឆ្នាំ)',
    prompt:
      'A calm, steady 45-year-old man with a deep, warm, trustworthy baritone voice suited for storytelling and narration.',
  },
  {
    id: 'adult_female',
    ageGroup: 'adult',
    gender: 'female',
    displayName: 'Mature Woman (45 yrs)',
    labelKm: '♀ ស្ត្រីវ័យកណ្តាល (45 ឆ្នាំ)',
    prompt:
      'A warm, poised 45-year-old woman with a gentle, resonant, mature voice suited for drama and heartfelt narration.',
  },
  {
    id: 'elder_male',
    ageGroup: 'elder',
    gender: 'male',
    displayName: 'Elder Grandfather (68 yrs)',
    labelKm: '♂ លោកតា (68 ឆ្នាំ)',
    prompt:
      'A wise 68-year-old grandfather with a warm, unhurried, slightly weathered elderly male voice full of life experience.',
  },
  {
    id: 'elder_female',
    ageGroup: 'elder',
    gender: 'female',
    displayName: 'Elder Grandmother (68 yrs)',
    labelKm: '♀ លោកយាយ (68 ឆ្នាំ)',
    prompt:
      'A kind, gentle 68-year-old grandmother with a soft, warm, slightly weathered elderly female voice.',
  },
];

export const PREBUILT_VOICES = [
  // Male voices (16 verified)
  { id: 'Charon', gender: 'male', ageGroup: 'adult', ageTag: 'Adult 30–45', trait: 'Informative', bestFor: 'Storyteller, documentary narrator' },
  { id: 'Orus', gender: 'male', ageGroup: 'adult', ageTag: 'Adult 30–45', trait: 'Firm', bestFor: 'Serious lead, dramatic narration' },
  { id: 'Algenib', gender: 'male', ageGroup: 'adult', ageTag: 'Mature 40–50', trait: 'Gravelly', bestFor: 'Horror, rugged mentor, gritty drama' },
  { id: 'Enceladus', gender: 'male', ageGroup: 'adult', ageTag: 'Adult 25–40', trait: 'Breathy', bestFor: 'Emotional whispers, suspense drama' },
  { id: 'Puck', gender: 'male', ageGroup: 'teen', ageTag: 'Teen / Young', trait: 'Upbeat', bestFor: 'Energetic anime hero, playful friend' },
  { id: 'Fenrir', gender: 'male', ageGroup: 'teen', ageTag: 'Teen / Young', trait: 'Excitable', bestFor: 'Shonen rival, high-energy moments' },
  { id: 'Iapetus', gender: 'male', ageGroup: 'adult', ageTag: 'Adult 25–40', trait: 'Clear', bestFor: 'Crisp lesson narration, explainer' },
  { id: 'Umbriel', gender: 'male', ageGroup: 'adult', ageTag: 'Adult 30–45', trait: 'Easy-going', bestFor: 'Calm mentor, supportive friend' },
  { id: 'Algieba', gender: 'male', ageGroup: 'adult', ageTag: 'Adult 25–40', trait: 'Smooth', bestFor: 'Silky narrator, romance drama' },
  { id: 'Rasalgethi', gender: 'male', ageGroup: 'adult', ageTag: 'Mature 40–50', trait: 'Informative', bestFor: 'Science explainer, documentary' },
  { id: 'Alnilam', gender: 'male', ageGroup: 'adult', ageTag: 'Adult 30–45', trait: 'Firm', bestFor: 'Strong protagonist, serious host' },
  { id: 'Schedar', gender: 'male', ageGroup: 'adult', ageTag: 'Adult 30–45', trait: 'Even', bestFor: 'Balanced neutral narrator' },
  { id: 'Achird', gender: 'male', ageGroup: 'teen', ageTag: 'Teen / Young', trait: 'Friendly', bestFor: 'Approachable tutor, casual vlog' },
  { id: 'Zubenelgenubi', gender: 'male', ageGroup: 'adult', ageTag: 'Adult 25–35', trait: 'Casual', bestFor: 'Everyday natural conversation' },
  { id: 'Sadachbia', gender: 'male', ageGroup: 'teen', ageTag: 'Teen / Young', trait: 'Lively', bestFor: 'Expressive comedy, animated host' },
  { id: 'Sadaltager', gender: 'male', ageGroup: 'adult', ageTag: 'Mature 40–50', trait: 'Knowledgeable', bestFor: 'Professor, deep-dive essay' },

  // Female voices (14 verified)
  { id: 'Aoede', gender: 'female', ageGroup: 'adult', ageTag: 'Adult 25–35', trait: 'Breezy', bestFor: 'Warm storyteller, friendly guide' },
  { id: 'Kore', gender: 'female', ageGroup: 'adult', ageTag: 'Adult 25–40', trait: 'Firm', bestFor: 'Confident heroine, clear teacher' },
  { id: 'Leda', gender: 'female', ageGroup: 'teen', ageTag: 'Teen / Young', trait: 'Youthful', bestFor: 'Young student, cheerful teen character' },
  { id: 'Zephyr', gender: 'female', ageGroup: 'teen', ageTag: 'Teen / Young', trait: 'Bright', bestFor: 'Youthful lead, upbeat host' },
  { id: 'Callirrhoe', gender: 'female', ageGroup: 'adult', ageTag: 'Adult 25–35', trait: 'Easy-going', bestFor: 'Relaxed dialogue, slice-of-life' },
  { id: 'Autonoe', gender: 'female', ageGroup: 'adult', ageTag: 'Mature 40–50', trait: 'Bright', bestFor: 'Resonant presenter, mature narrator' },
  { id: 'Despina', gender: 'female', ageGroup: 'adult', ageTag: 'Adult 25–40', trait: 'Smooth', bestFor: 'Gentle narrator, soothing tone' },
  { id: 'Erinome', gender: 'female', ageGroup: 'adult', ageTag: 'Adult 25–40', trait: 'Clear', bestFor: 'Articulate educator, language teacher' },
  { id: 'Laomedeia', gender: 'female', ageGroup: 'teen', ageTag: 'Teen / Young', trait: 'Upbeat', bestFor: 'Enthusiastic co-host, anime sidekick' },
  { id: 'Achernar', gender: 'female', ageGroup: 'teen', ageTag: 'Teen / Young', trait: 'Soft', bestFor: 'Shy character, emotional monologue' },
  { id: 'Gacrux', gender: 'female', ageGroup: 'adult', ageTag: 'Mature 40–50', trait: 'Mature', bestFor: 'Wise mother, senior mentor' },
  { id: 'Pulcherrima', gender: 'female', ageGroup: 'adult', ageTag: 'Adult 25–35', trait: 'Forward', bestFor: 'Bold rival, assertive speaker' },
  { id: 'Vindemiatrix', gender: 'female', ageGroup: 'adult', ageTag: 'Mature 40–50', trait: 'Gentle', bestFor: 'Kind mother, caring healer' },
  { id: 'Sulafat', gender: 'female', ageGroup: 'adult', ageTag: 'Adult 25–40', trait: 'Warm', bestFor: 'Storyteller, comforting voice' },
];

export function getVoiceMeta(voiceId, customVoices = []) {
  const prebuilt = PREBUILT_VOICES.find((v) => v.id.toLowerCase() === String(voiceId || '').toLowerCase());
  if (prebuilt) return prebuilt;
  const custom = (customVoices || []).find((v) => v.id === voiceId);
  if (custom) {
    return {
      id: custom.id,
      displayName: custom.displayName,
      gender: custom.gender || 'neutral',
      ageGroup: custom.ageGroup || 'custom',
      ageTag: custom.ageTag || custom.trait || 'Custom',
      trait: custom.trait || 'Designed',
      isCustom: true,
    };
  }
  return null;
}

export function formatVoiceShortBadge(voiceId, customVoices = []) {
  const meta = getVoiceMeta(voiceId, customVoices);
  if (!meta) return String(voiceId || '').startsWith('voice_') ? 'Custom Voice' : voiceId || 'Voice';
  const icon = meta.gender === 'male' ? '♂' : meta.gender === 'female' ? '♀' : '★';
  const name = meta.isCustom ? meta.displayName || 'Custom' : meta.id;
  return `${icon} ${name}`;
}

export function pickVoiceByPreference({ gender = 'male', ageGroup = 'adult', index = 0 } = {}) {
  const poolByGender = PREBUILT_VOICES.filter((v) => v.gender === gender);
  const pool = poolByGender.length ? poolByGender : PREBUILT_VOICES;

  let preferred = pool;
  if (ageGroup === 'teen' || ageGroup === 'kid') {
    const youngPool = pool.filter((v) => v.ageGroup === 'teen');
    if (youngPool.length) preferred = youngPool;
  } else if (ageGroup === 'elder') {
    const maturePool = pool.filter((v) => v.ageTag.includes('40–50'));
    if (maturePool.length) preferred = maturePool;
  } else {
    const adultPool = pool.filter((v) => v.ageGroup === 'adult');
    if (adultPool.length) preferred = adultPool;
  }

  return preferred[index % preferred.length].id;
}

export const INLINE_VOCAL_TAGS = [
  { tag: '<short pause>', label: 'Short Pause' },
  { tag: '<long pause>', label: 'Long Pause' },
  { tag: '<sigh>', label: 'Sigh' },
  { tag: '<laugh>', label: 'Laugh' },
  { tag: '<chuckle>', label: 'Chuckle' },
  { tag: '<gasp>', label: 'Gasp' },
  { tag: '<breath>', label: 'Breath' },
  { tag: '<whispers>', label: 'Whisper' },
  { tag: '<cry>', label: 'Cry' },
  { tag: '<giggle>', label: 'Giggle' },
  { tag: '<cough>', label: 'Cough' },
  { tag: '<shout>', label: 'Shout' },
];

export const STYLE_PRESETS = [
  'Warm, clear storyteller at a steady natural pace',
  'Excited, high-energy anime hero full of determination',
  'Soft, trembling whisper filled with hidden emotion',
  'Calm, patient teacher speaking slowly and clearly',
  'Tense, dramatic confrontation with sharp urgency',
  'Gentle, comforting tone with a slight smile',
  'Playful, teasing tone with light energy',
  'Serious, mysterious documentary narrator',
];

export const SAMPLE_STORY_TEXT = `Scene 1: Rain at the Train Station (Phnom Penh Evening)
Narrator: ភ្លៀងធ្លាក់យ៉ាងខ្លាំងនៅល្ងាចនោះ។ សុខា ឈរចាំនៅមុខស្ថានីយ៍រថភ្លើង ដោយកាន់សំបុត្រមួយសន្លឹកក្នុងដៃ។
Sokha: តើបងពិតជាមិនមកមែនទេ? ខ្ញុំចាំបងតាំងពីម៉ោងប្រាំមកម្ល៉េះ...
Dara: សុខា! ឈប់សិន! កុំទាន់ឡើងរថភ្លើងអី! បងរត់មកដល់ហើយ!
Sokha: បងតារា! ហេតុអ្វីបានជាបងមកយឺតម្ល៉េះ? ខ្ញុំស្មានតែបងភ្លេចសន្យារបស់យើងហើយ!

Scene 2: The Promise
Dara: បងមិនដែលភ្លេចទេ។ នេះជាកាដូដែលបងសន្យាទុកឲ្យអូន។
Narrator: នៅក្រោមដំណក់ភ្លៀងត្រជាក់ ស្នាមញញឹមដ៏កក់ក្តៅបានលេចឡើងម្តងទៀត។`;

export const SAMPLE_WORKFLOW_JSON = JSON.stringify(
  {
    projectTitle: 'English Cafe Lesson — Episode 1',
    contentMode: 'language',
    scenes: [
      {
        sceneNumber: 1,
        sceneTitle: 'Greeting & Warm Welcome',
        lines: [
          {
            speaker: 'Teacher',
            voice: 'Erinome',
            style: 'warm, encouraging language teacher speaking clearly',
            text: 'សួស្តីអ្នកទាំងអស់គ្នា! <short pause> ថ្ងៃនេះយើងរៀនឃ្លាភាសាអង់គ្លេសសាមញ្ញៗសម្រាប់កម្ម៉ង់កាហ្វេ។',
            pauseAfterMs: 400,
          },
          {
            speaker: 'Teacher',
            voice: 'Erinome',
            style: 'slow, crystal-clear English pronunciation for learners',
            text: 'Repeat after me: <short pause> "Can I have an iced latte, please?" <long pause>',
            pauseAfterMs: 700,
          },
          {
            speaker: 'Student',
            voice: 'Leda',
            style: 'friendly, enthusiastic student practicing politely',
            text: 'Can I have an iced latte, please? <chuckle> ងាយស្រួលមែន!',
            pauseAfterMs: 350,
          },
        ],
      },
    ],
  },
  null,
  2
);
