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
} from 'lucide-react';
import {
  CONTENT_MODES,
  LANGUAGE_MODES,
  TTS_MODELS,
  AGE_CATEGORIES,
  SAMPLE_STORY_TEXT,
  SAMPLE_WORKFLOW_JSON,
} from '../data/voices';
import {
  detectJsonScript,
  extractDocxText,
  estimatePackedBlockCount,
} from '../services/scriptParser';
import { t } from '../data/i18n';

export default function ImportTab({
  lang,
  rawScript,
  onChangeRawScript,
  onDocxUploaded,
  contentMode,
  onChangeContentMode,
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
  const estimatedBlocks = useMemo(
    () => (quotaSaver && !jsonInfo?.lineCount ? estimatePackedBlockCount(rawScript) : 0),
    [rawScript, quotaSaver, jsonInfo?.lineCount]
  );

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

      {/* Script / JSON Input Panel */}
      <div className="panel">
        <div className="panel-header" style={{ flexWrap: 'wrap' }}>
          <h2 className="panel-title">
            <BookOpen size={16} />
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
          rows={7}
          value={rawScript}
          onChange={(e) => onChangeRawScript(e.target.value)}
          placeholder={t(lang, 'pastePlaceholder')}
        />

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
                ? 'អ្នកអាចទាញចូលភ្លាមៗដោយមិនអស់ Token ឬឲ្យ AI ជួយកែសម្រួលអារម្មណ៍បន្ថែម!'
                : 'Import instantly at zero AI cost, or let AI Director enrich styles & vocal tags.'}
            </div>
          </div>
        )}
      </div>

      {/* Content Mode & Language Panel */}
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
              <div className="mode-card-title" style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                <span>{m.label}</span>
              </div>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--accent)', marginBottom: 2 }}>
                {lang === 'km' ? m.badgeKm : m.badge}
              </div>
              <div className="mode-card-hint">{lang === 'km' ? m.descKm : m.desc}</div>
            </button>
          ))}
        </div>

        <div className="divider" />

        <span className="field-label">
          {lang === 'km' ? 'ភេទ និងវ័យអ្នកនិទានរឿង (Narrator Voice)' : 'Narrator Voice Gender & Age'}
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
        <div className="chip-row" style={{ marginBottom: 10 }}>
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
          <div style={{ fontSize: 12.2, color: 'var(--ink-secondary)', marginBottom: 10, lineHeight: 1.5 }}>
            {lang === 'km'
              ? 'សម្រាប់សំឡេងក្មេង (5–10 ឆ្នាំ) ឬ មនុស្សចាស់ (60–75 ឆ្នាំ) ពិតៗ៖ ចូលផ្ទាំង '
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
                ? 'រឿង 1–2 តួអង្គ (≤ 8 នាទី) ប្រើតែ 1 Request! រឿងវែង ឬ 3–5 តួអង្គកាត់តាម 2 តួអង្គ/Request (សុវត្ថិភាពក្រោម 10 នាទី ហើយ Subtitle .srt នៅតែកាត់ជាប្រយោគខ្លីៗ)។'
                : 'Packs 1–2 speaker stories (≤ 8 min) into 1 request, and longer or 3–5 speaker scripts into minimal 2-speaker blocks safely under the 10m limit.'}
            </span>
          </span>
        </label>
      </div>

      {directorError && (
        <div className="info-banner amber" role="alert">
          <div style={{ flex: 1 }}>
            <strong>{lang === 'km' ? 'AI Director មានបញ្ហា៖ ' : 'AI Director error: '}</strong>
            {directorError}
          </div>
        </div>
      )}

      {/* Use My Own Gemini Pro (0 API Quota) */}
      <div className="panel" style={{ background: 'var(--bg-surface)' }}>
        <div className="panel-header" style={{ marginBottom: 8 }}>
          <h2 className="panel-title">
            <Sparkles size={16} color="var(--accent)" />
            <span>
              {lang === 'km'
                ? 'ប្រើ Gemini Pro ផ្ទាល់ខ្លួនជា AI Director (អស់ 0 Quota)'
                : 'Use Your Own Gemini Pro as AI Director (0 API Cost)'}
            </span>
          </h2>
        </div>
        <p style={{ fontSize: 13, color: 'var(--ink-secondary)', margin: '0 0 11px', lineHeight: 1.55 }}>
          {lang === 'km'
            ? '១) ចុច Copy Prompt → បើក Gemini Pro ហើយ Paste ផ្ញើ → ២) Copy ចម្លើយ JSON ពី Gemini Pro → ៣) ត្រឡប់មកចុច "Paste JSON" ខាងក្រោម!'
            : '1) Tap Copy Prompt & paste into Gemini Pro → 2) Copy Gemini Pro’s JSON reply → 3) Return here & tap Paste JSON!'}
        </p>

        <div className="two-col">
          <button
            type="button"
            id="copy-gemini-pro-prompt-btn"
            className="btn btn-primary"
            disabled={!rawScript.trim()}
            onClick={() => onCopyPromptForGeminiPro(true)}
          >
            <Copy size={15} />
            <span>{lang === 'km' ? 'Copy & បើក Gemini' : 'Copy & Open Gemini'}</span>
            <ExternalLink size={13} />
          </button>

          <button
            type="button"
            id="paste-gemini-pro-json-btn"
            className="btn btn-sage"
            onClick={onPasteGeminiProJson}
          >
            <ClipboardPaste size={15} />
            <span>{lang === 'km' ? 'Paste JSON ចូល Studio' : 'Paste JSON to Studio'}</span>
          </button>
        </div>

        <button
          type="button"
          className="chip"
          style={{ marginTop: 9 }}
          disabled={!rawScript.trim()}
          onClick={() => onCopyPromptForGeminiPro(false)}
        >
          <Copy size={12} />
          <span>
            {lang === 'km'
              ? 'Copy តែ Prompt (មិនបើក Browser — សម្រាប់ Paste ចូល Gemini App)'
              : 'Copy Prompt Only (for pasting into Gemini mobile app)'}
          </span>
        </button>
      </div>

      {/* Action Buttons */}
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

        <button
          type="button"
          id="ai-direct-btn"
          className="btn btn-secondary btn-block"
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
          <button
            type="button"
            id="quick-split-btn"
            className="btn btn-subtle btn-block"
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
        )}
      </div>
    </section>
  );
}
