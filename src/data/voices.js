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

export const PREBUILT_VOICES = [
  { id: 'Zephyr', trait: 'Bright', bestFor: 'Youthful lead, upbeat host' },
  { id: 'Puck', trait: 'Upbeat', bestFor: 'Energetic anime hero, playful friend' },
  { id: 'Charon', trait: 'Informative', bestFor: 'Documentary narrator, explainer' },
  { id: 'Kore', trait: 'Firm', bestFor: 'Confident heroine, clear teacher' },
  { id: 'Fenrir', trait: 'Excitable', bestFor: 'Shonen rival, high-energy moments' },
  { id: 'Leda', trait: 'Youthful', bestFor: 'Young student, cheerful character' },
  { id: 'Orus', trait: 'Firm', bestFor: 'Serious commander, dramatic lead' },
  { id: 'Aoede', trait: 'Breezy', bestFor: 'Warm storyteller, friendly guide' },
  { id: 'Callirrhoe', trait: 'Easy-going', bestFor: 'Relaxed dialogue, slice-of-life' },
  { id: 'Autonoe', trait: 'Bright', bestFor: 'Lively presenter, language coach' },
  { id: 'Enceladus', trait: 'Breathy', bestFor: 'Emotional whispers, heartfelt drama' },
  { id: 'Iapetus', trait: 'Clear', bestFor: 'Crisp lesson narration, news' },
  { id: 'Umbriel', trait: 'Easy-going', bestFor: 'Calm mentor, supportive friend' },
  { id: 'Algieba', trait: 'Smooth', bestFor: 'Silky narrator, romance drama' },
  { id: 'Despina', trait: 'Smooth', bestFor: 'Gentle narrator, soothing tone' },
  { id: 'Erinome', trait: 'Clear', bestFor: 'Articulate educator, clear diction' },
  { id: 'Algenib', trait: 'Gravelly', bestFor: 'Villain, rugged elder, gritty drama' },
  { id: 'Rasalgethi', trait: 'Informative', bestFor: 'Science explainer, documentary' },
  { id: 'Laomedeia', trait: 'Upbeat', bestFor: 'Enthusiastic co-host, anime sidekick' },
  { id: 'Achernar', trait: 'Soft', bestFor: 'Shy character, emotional monologue' },
  { id: 'Alnilam', trait: 'Firm', bestFor: 'Strong protagonist, serious host' },
  { id: 'Schedar', trait: 'Even', bestFor: 'Balanced neutral narrator' },
  { id: 'Gacrux', trait: 'Mature', bestFor: 'Wise elder, senior mentor' },
  { id: 'Pulcherrima', trait: 'Forward', bestFor: 'Bold rival, assertive speaker' },
  { id: 'Achird', trait: 'Friendly', bestFor: 'Approachable teacher, casual vlog' },
  { id: 'Zubenelgenubi', trait: 'Casual', bestFor: 'Everyday natural conversation' },
  { id: 'Vindemiatrix', trait: 'Gentle', bestFor: 'Kind mother, caring healer' },
  { id: 'Sadachbia', trait: 'Lively', bestFor: 'Expressive comedy, animated host' },
  { id: 'Sadaltager', trait: 'Knowledgeable', bestFor: 'Professor, deep-dive essay' },
  { id: 'Sulafat', trait: 'Warm', bestFor: 'Storyteller, comforting voice' },
];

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
