import { useMemo, useRef } from 'react';
import {
  Upload,
  Sparkles,
  FileJson,
  Scissors,
  Trash2,
  Loader2,
  BookOpen,
  CheckCircle2,
  Copy,
  ClipboardPaste,
  ExternalLink,
  AlertTriangle,
  Wand2,
} from 'lucide-react';
import {
  CONTENT_MODES,
  STORY_GENRES,
  detectGenresFromScript,
  LANGUAGE_MODES,
  TTS_MODELS,
  AGE_CATEGORIES,
  SAMPLE_STORY_TEXT,
  SAMPLE_WORKFLOW_JSON,
} from '../data/voices';
import {
  detectJsonScript,
  extractDocxText,
  estimateScriptMetrics,
} from '../services/scriptParser';
import { t } from '../data/i18n';

export default function ImportTab({
  lang,
  rawScript,
  onChangeRawScript,
  onDocxUploaded,
  contentMode,
  onChangeContentMode,
  genres = [],
  onChangeGenres,
  languageMode,
  onChangeLanguageMode,
  ttsModel,
  onChangeTtsModel,
  narratorGender,
  onChangeNarratorGender,
  narratorAge,
  onChangeNarratorAge,
  onGoToCast,
  quotaSaver,
  onChangeQuotaSaver,
  directorError,
  isDirecting,
  hasApiKey,
  onOpenSettings,
  onCopyPromptForGeminiPro,
  onPasteGeminiProJson,
  onRunAiDirector,
  onImportJsonInstant,
  onQuickSplitOffline,
}) {
  const fileInputRef = useRef(null);

  const jsonInfo = useMemo(() => detectJsonScript(rawScript), [rawScript]);
  const metrics = useMemo(() => estimateScriptMetrics(rawScript), [rawScript]);
  const estimatedBlocks = useMemo(
    () => (quotaSaver && !jsonInfo?.lineCount ? metrics.estimatedRequests : 0),
    [metrics.estimatedRequests, quotaSaver, jsonInfo?.lineCount]
  );

  const meterPercent = useMemo(() => {
    if (!metrics.chars) return 0;
    return Math.min(100, Math.round((metrics.chars / metrics.recommendedMaxChars) * 100));
  }, [metrics.chars, metrics.recommendedMaxChars]);

  const handleToggleGenre = (genreId) => {
    if (!onChangeGenres) return;
    if (genres.includes(genreId)) {
      onChangeGenres(genres.filter((g) => g !== genreId));
    } else {
      onChangeGenres([...genres, genreId]);
    }
  };

  const handleAutoDetectGenres = () => {
    if (!onChangeGenres) return;
    const detected = detectGenresFromScript(rawScript);
    if (detected.length > 0) {
      onChangeGenres(detected);
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    if (lowerName.endsWith('.docx')) {
      try {
        const buffer = await file.arrayBuffer();
        const extracted = await extractDocxText(buffer);
        if (onDocxUploaded) {
          onDocxUploaded({
            text: extracted.text,
            detectedTitle: extracted.detectedTitle,
            fileName: file.name,
            paragraphCount: extracted.paragraphCount,
          });
        } else {
          onChangeRawScript(extracted.text);
        }
      } catch (err) {
        if (onDocxUploaded) {
          onDocxUploaded({ error: err?.message || 'Could not read .docx file.' });
        }
      }
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      onChangeRawScript(content);
    };
    reader.readAsText(file);
  };

  const handleSelectMode = (modeId) => {
    onChangeContentMode(modeId);
    const found = CONTENT_MODES.find((m) => m.id === modeId);
    if (found?.defaultModel) {
      onChangeTtsModel(found.defaultModel);
    }
  };

  return (
    <section aria-label="Import Script">
      <div className="page-header">
        <h1>{t(lang, 'importTitle')}</h1>
        <p>{t(lang, 'importSubtitle')}</p>
      </div>

      {!hasApiKey && (
        <div className="info-banner amber">
          <div style={{ flex: 1 }}>
            <strong>{lang === 'km' ? 'ជំហានដំបូង៖' : 'First step:'}</strong>{' '}
            {lang === 'km'
              ? 'បញ្ចូល Google AI Studio API Key របស់អ្នកជាមុនសិន ដើម្បីឲ្យ AI បំបែក Script និងបង្កើតសំឡេង។'
              : 'Add your Google AI Studio API Key first so AI can direct your script and generate voices.'}
          </div>
          <button type="button" className="btn btn-sm btn-primary" onClick={onOpenSettings}>
            {t(lang, 'apiKeyNeeded')}
          </button>
        </div>
      )}

      {/* Panel 1: Script / File Input + Live 10-Min Meter + Inline Gemini Pro Workflow */}
      <div className="panel">
        <div className="panel-header" style={{ flexWrap: 'wrap' }}>
          <h2 className="panel-title">
            <BookOpen size={16} color="var(--accent)" />
            <span>{lang === 'km' ? '១. បញ្ចូល Script' : '1. Script / File'}</span>
          </h2>
          <input
            ref={fileInputRef}
            type="file"
            accept=".docx,.txt,.md,.json,.srt,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,application/json"
            className="sr-only"
            onChange={handleFileUpload}
          />
          <button
            type="button"
            id="upload-script-btn"
            className="btn btn-sm btn-secondary"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={14} />
            <span>{t(lang, 'uploadFile')}</span>
          </button>
        </div>

        <textarea
          id="script-textarea"
          className="textarea"
          rows={6}
          value={rawScript}
          onChange={(e) => onChangeRawScript(e.target.value)}
          placeholder={t(lang, 'pastePlaceholder')}
        />

        {/* Live Character / Duration / Request Meter */}
        <div className={`script-meter ${metrics.overTenMin ? 'is-warn' : ''}`} id="script-length-meter">
          <div className="script-meter-top">
            <span>
              <strong>{metrics.chars.toLocaleString()}</strong> / ~
              {metrics.recommendedMaxChars.toLocaleString()}{' '}
              {lang === 'km' ? 'តួអក្សរ' : 'chars'}
            </span>
            <span>
              {metrics.chars > 0 ? (
                <>
                  ~<strong>{metrics.estimatedMinutes}</strong> {lang === 'km' ? 'នាទី' : 'min'}
                  {!jsonInfo?.lineCount && (
                    <>
                      {' '}
                      · ~<strong>{metrics.estimatedRequests}</strong> Req
                    </>
                  )}
                </>
              ) : lang === 'km' ? (
                'ណែនាំក្រោម 10 នាទី'
              ) : (
                'Recommended ≤ 10 min'
              )}
            </span>
          </div>
          <div className="script-meter-track">
            <div
              className={`script-meter-fill ${metrics.overTenMin ? 'is-warn' : ''}`}
              style={{ width: `${meterPercent}%` }}
            />
          </div>
          {metrics.overTenMin && (
            <div className="script-meter-warn">
              <AlertTriangle size={13} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>
                {lang === 'km'
                  ? 'Script នេះលើស ~10 នាទី — នៅតែអាចបង្កើតបាន (App នឹងបំបែកជាប្លុកសុវត្ថិភាព) តែណែនាំកាត់ក្រោម ~7,800 តួអក្សរ ដើម្បីសន្សំ Request!'
                  : 'Over ~10 min — still works (auto-split into safe blocks), though keeping under ~7,800 Khmer chars saves Free Tier requests.'}
              </span>
            </div>
          )}
        </div>

        {/* Inline Gemini Pro 0-Quota Workflow (Right inside Panel 1!) */}
        <div className="gemini-inline-bar">
          <div className="gemini-inline-head">
            <Sparkles size={13} color="var(--accent)" />
            <span>
              {lang === 'km'
                ? 'ប្រើ Gemini Pro ផ្ទាល់ខ្លួនបំបែក Script & តួអង្គ (0 API Quota)'
                : 'Direct via your own Gemini Pro (0 API Quota)'}
            </span>
          </div>
          <div className="gemini-inline-actions">
            <button
              type="button"
              id="copy-gemini-pro-prompt-btn"
              className="btn btn-sm btn-primary"
              style={{ flex: 1 }}
              disabled={!rawScript.trim()}
              onClick={() => onCopyPromptForGeminiPro(true)}
            >
              <Copy size={14} />
              <span>{lang === 'km' ? 'Copy → Gemini' : 'Copy → Gemini'}</span>
              <ExternalLink size={12} />
            </button>

            <button
              type="button"
              id="paste-gemini-pro-json-btn"
              className="btn btn-sm btn-sage"
              style={{ flex: 1 }}
              onClick={onPasteGeminiProJson}
            >
              <ClipboardPaste size={14} />
              <span>{lang === 'km' ? 'Paste JSON' : 'Paste JSON'}</span>
            </button>

            <button
              type="button"
              className="icon-btn"
              style={{ height: 34, width: 34 }}
              disabled={!rawScript.trim()}
              title={lang === 'km' ? 'Copy តែ Prompt (មិនបើក Browser)' : 'Copy Prompt Only'}
              onClick={() => onCopyPromptForGeminiPro(false)}
            >
              <Copy size={14} />
            </button>
          </div>
        </div>

        {/* Sample / Clear Chips */}
        <div className="chip-row" style={{ marginTop: 10 }}>
          <button
            type="button"
            id="load-sample-story-btn"
            className="chip"
            onClick={() => {
              onChangeRawScript(SAMPLE_STORY_TEXT);
              handleSelectMode('drama');
              onChangeLanguageMode('km');
            }}
          >
            {t(lang, 'loadSampleStory')}
          </button>
          <button
            type="button"
            id="load-sample-json-btn"
            className="chip"
            onClick={() => {
              onChangeRawScript(SAMPLE_WORKFLOW_JSON);
              handleSelectMode('language');
              onChangeLanguageMode('km-en');
            }}
          >
            <FileJson size={13} />
            <span>{t(lang, 'loadSampleJson')}</span>
          </button>
          {rawScript.trim() && (
            <button
              type="button"
              className="chip"
              onClick={() => onChangeRawScript('')}
              style={{ marginLeft: 'auto' }}
            >
              <Trash2 size={13} />
              <span>{t(lang, 'clearText')}</span>
            </button>
          )}
        </div>

        {jsonInfo && jsonInfo.lineCount > 0 && (
          <div className="info-banner sage" style={{ marginTop: 12, marginBottom: 0 }}>
            <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <div style={{ flex: 1 }}>
              <strong>{t(lang, 'jsonDetected')}:</strong> {jsonInfo.sceneCount}{' '}
              {lang === 'en' && jsonInfo.sceneCount === 1 ? 'scene' : t(lang, 'scenes')},{' '}
              {jsonInfo.lineCount}{' '}
              {lang === 'en' && jsonInfo.lineCount === 1 ? 'line' : t(lang, 'lines')}.{' '}
              {lang === 'km'
                ? 'អ្នកអាចទាញចូលភ្លាមៗដោយមិនអស់ Token!'
                : 'Ready to import instantly at zero AI cost!'}
            </div>
          </div>
        )}
      </div>

      {/* Panel 2: Content Type + Multi-Select Story Genres + Voice Preferences */}
      <div className="panel">
        <span className="field-label">{t(lang, 'contentMode')}</span>
        <div className="mode-grid">
          {CONTENT_MODES.map((mode) => (
            <button
              key={mode.id}
              type="button"
              id={`mode-${mode.id}`}
              className={`mode-card ${contentMode === mode.id ? 'active' : ''}`}
              onClick={() => handleSelectMode(mode.id)}
            >
              <div className="mode-card-title">{lang === 'km' ? mode.labelKm : mode.label}</div>
              <div className="mode-card-hint">{lang === 'km' ? mode.hintKm : mode.hint}</div>
            </button>
          ))}
        </div>

        <div className="divider" />

        {/* Multi-Select Story Genres */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            marginBottom: 8,
          }}
        >
          <span className="field-label" style={{ marginBottom: 0 }}>
            {lang === 'km' ? 'ប្រភេទអារម្មណ៍រឿង (ជ្រើសបានច្រើន)' : 'Story Genres (Multi-Select)'}
            {genres.length > 0 && (
              <span
                style={{
                  marginLeft: 6,
                  padding: '1px 7px',
                  borderRadius: 999,
                  background: 'var(--accent-soft)',
                  color: 'var(--accent)',
                  fontSize: 11,
                }}
              >
                {genres.length}
              </span>
            )}
          </span>
          {rawScript.trim().length > 20 && (
            <button
              type="button"
              id="auto-detect-genres-btn"
              className="chip"
              style={{ padding: '3px 9px', fontSize: 11.5 }}
              onClick={handleAutoDetectGenres}
            >
              <Wand2 size={12} color="var(--accent)" />
              <span>{lang === 'km' ? 'ចាប់ស្វ័យប្រវត្តិ' : 'Auto Detect'}</span>
            </button>
          )}
        </div>

        <div className="chip-row" id="genre-selector-row">
          {STORY_GENRES.map((g) => {
            const active = genres.includes(g.id);
            return (
              <button
                key={g.id}
                type="button"
                id={`genre-${g.id}`}
                className={`genre-chip ${active ? 'active' : ''}`}
                onClick={() => handleToggleGenre(g.id)}
              >
                <span>{g.emoji}</span>
                <span>{lang === 'km' ? g.labelKm : g.label}</span>
              </button>
            );
          })}
        </div>

        <div className="divider" />

        {/* Language & TTS Model */}
        <span className="field-label">{t(lang, 'languageMode')}</span>
        <div className="chip-row" style={{ marginBottom: 14 }}>
          {LANGUAGE_MODES.map((lm) => (
            <button
              key={lm.id}
              type="button"
              className={`chip ${languageMode === lm.id ? 'active' : ''}`}
              onClick={() => onChangeLanguageMode(lm.id)}
            >
              {lang === 'km' ? lm.labelKm : lm.label}
            </button>
          ))}
        </div>

        <span className="field-label">{t(lang, 'ttsModel')}</span>
        <div className="two-col">
          {TTS_MODELS.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`mode-card ${ttsModel === m.id ? 'active' : ''}`}
              onClick={() => onChangeTtsModel(m.id)}
            >
              <div className="mode-card-title">{m.label}</div>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--accent)', marginBottom: 2 }}>
                {lang === 'km' ? m.badgeKm : m.badge}
              </div>
              <div className="mode-card-hint">{lang === 'km' ? m.descKm : m.desc}</div>
            </button>
          ))}
        </div>

        <div className="divider" />

        {/* Narrator Gender & Age */}
        <span className="field-label">
          {lang === 'km' ? 'ភេទ និងវ័យអ្នកនិទានរឿង (Narrator)' : 'Narrator Voice Gender & Age'}
        </span>
        <div className="chip-row" style={{ marginBottom: 8 }}>
          <button
            type="button"
            id="gender-male-btn"
            className={`chip ${narratorGender !== 'female' ? 'active' : ''}`}
            onClick={() => onChangeNarratorGender('male')}
          >
            ♂ {lang === 'km' ? 'សំឡេងប្រុស (Male)' : 'Male'}
          </button>
          <button
            type="button"
            id="gender-female-btn"
            className={`chip ${narratorGender === 'female' ? 'active' : ''}`}
            onClick={() => onChangeNarratorGender('female')}
          >
            ♀ {lang === 'km' ? 'សំឡេងស្រី (Female)' : 'Female'}
          </button>
        </div>
        <div className="chip-row" style={{ marginBottom: 8 }}>
          {AGE_CATEGORIES.map((age) => (
            <button
              key={age.id}
              type="button"
              id={`age-${age.id}-btn`}
              className={`chip ${(narratorAge || 'adult') === age.id ? 'active' : ''}`}
              onClick={() => onChangeNarratorAge(age.id)}
            >
              {lang === 'km' ? age.labelKm : age.label}
            </button>
          ))}
        </div>
        {(narratorAge === 'kid' || narratorAge === 'elder') && (
          <div style={{ fontSize: 12.2, color: 'var(--ink-secondary)', marginBottom: 8, lineHeight: 1.5 }}>
            {lang === 'km'
              ? 'សម្រាប់សំឡេងក្មេង (5–10) ឬ មនុស្សចាស់ (60–75) ពិតៗ៖ ចូលផ្ទាំង '
              : 'For authentic Kid (5–10) or Elder (60–75) voices, create one in 1 tap under '}
            <button
              type="button"
              style={{
                border: 'none',
                background: 'none',
                padding: 0,
                color: 'var(--accent)',
                fontWeight: 700,
                cursor: 'pointer',
                textDecoration: 'underline',
              }}
              onClick={onGoToCast}
            >
              {lang === 'km' ? 'សំឡេងតួ (Cast) → បង្កើតសំឡេងតាមវ័យ' : 'Cast → Age Voice Designer'}
            </button>
          </div>
        )}

        <div className="divider" />

        <label
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: 9,
            fontSize: 13.5,
            cursor: 'pointer',
          }}
        >
          <input
            type="checkbox"
            id="quota-saver-toggle"
            style={{ marginTop: 4 }}
            checked={Boolean(quotaSaver)}
            onChange={(e) => onChangeQuotaSaver(e.target.checked)}
          />
          <span>
            <strong>
              {lang === 'km'
                ? 'បង្រួមសន្សំ Request អតិបរមា (Quota Saver)'
                : 'Max Request Saver (Auto-Pack ~7–8 min/block)'}
            </strong>
            <br />
            <span style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
              {lang === 'km'
                ? 'រឿង 1–2 តួអង្គ (≤ 8 នាទី) ប្រើតែ 1 Request! រឿងវែង ឬ 3–5 តួអង្គកាត់តាម 2 តួអង្គ/Request (Subtitle .srt នៅតែកាត់ជាប្រយោគខ្លីៗ)។'
                : 'Packs 1–2 speaker stories (≤ 8 min) into 1 request, and longer or 3–5 speaker scripts into minimal 2-speaker blocks.'}
            </span>
          </span>
        </label>
      </div>

      {/* Primary Action Buttons (with AI Director error placed right beside the button) */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
        {jsonInfo && jsonInfo.lineCount > 0 && (
          <button
            type="button"
            id="instant-json-import-btn"
            className="btn btn-sage btn-block"
            disabled={isDirecting}
            onClick={() => onImportJsonInstant(jsonInfo.parsed)}
          >
            <FileJson size={18} />
            <span>{t(lang, 'instantJsonBtn')}</span>
          </button>
        )}

        {directorError && (
          <div className="info-banner amber" role="alert" style={{ marginBottom: 0 }}>
            <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <div style={{ flex: 1, fontSize: 13 }}>
              <strong>{lang === 'km' ? 'AI Split (API) មានបញ្ហា៖ ' : 'AI Split (API) error: '}</strong>
              {directorError}
            </div>
          </div>
        )}

        <button
          type="button"
          id="ai-direct-btn"
          className="btn btn-primary btn-block"
          disabled={isDirecting || !rawScript.trim()}
          onClick={onRunAiDirector}
        >
          {isDirecting ? <Loader2 size={18} className="spin" /> : <Sparkles size={18} />}
          <span>
            {isDirecting
              ? t(lang, 'aiDirecting')
              : `${t(lang, 'aiDirectBtn')} (API)`}
          </span>
        </button>

        {rawScript.trim() && (!jsonInfo || jsonInfo.lineCount === 0) && (
          <div>
            <button
              type="button"
              id="quick-split-btn"
              className="btn btn-secondary btn-block"
              disabled={isDirecting}
              onClick={onQuickSplitOffline}
            >
              <Scissors size={16} />
              <span>
                {t(lang, 'quickSplitBtn')}
                {estimatedBlocks > 0
                  ? lang === 'km'
                    ? ` (~${estimatedBlocks} ប្លុក)`
                    : ` (~${estimatedBlocks} ${estimatedBlocks === 1 ? 'block' : 'blocks'})`
                  : ''}
              </span>
            </button>
            <div
              style={{
                fontSize: 11.8,
                color: 'var(--ink-muted)',
                textAlign: 'center',
                marginTop: 5,
              }}
            >
              {lang === 'km'
                ? 'Cut Offline៖ កាត់តាមកថាខណ្ឌ ឬ "ឈ្មោះតួ: ពាក្យនិយាយ" ភ្លាមៗ (មិនប្រើ API និងមិនបន្ថែម tag អារម្មណ៍ស្វ័យប្រវត្តិទេ)'
                : 'Cut Offline: splits by paragraphs or "Speaker: text" lines instantly (0 API, no AI emotion tags added)'}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
