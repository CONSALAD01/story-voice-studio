import { useState } from 'react';
import { X, Eye, EyeOff, CheckCircle2, AlertCircle, Loader2, Smartphone, KeyRound } from 'lucide-react';
import { testApiKey } from '../services/geminiClient';
import { t } from '../data/i18n';

export default function SettingsModal({ lang, apiKey, onSaveApiKey, onClose }) {
  const [draftKey, setDraftKey] = useState(apiKey || '');
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await testApiKey(draftKey.trim());
    setTestResult(res);
    setTesting(false);
  };

  const handleSave = (e) => {
    e.preventDefault();
    onSaveApiKey(draftKey.trim());
    onClose();
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="settings-title" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2 id="settings-title">{t(lang, 'settingsTitle')}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSave}>
          <label className="field-label" htmlFor="api-key-input">
            <KeyRound size={12} style={{ marginRight: 5, verticalAlign: -1 }} />
            {t(lang, 'apiKeyLabel')}
          </label>
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              id="api-key-input"
              type={showKey ? 'text' : 'password'}
              className="input"
              value={draftKey}
              onChange={(e) => {
                setDraftKey(e.target.value);
                setTestResult(null);
              }}
              placeholder="AIzaSy..."
              autoComplete="off"
              spellCheck="false"
            />
            <button
              type="button"
              className="icon-btn"
              style={{ height: 46, width: 46 }}
              onClick={() => setShowKey((s) => !s)}
              aria-label={showKey ? 'Hide key' : 'Show key'}
            >
              {showKey ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
          <p style={{ fontSize: 12.5, color: 'var(--ink-secondary)', margin: '7px 0 12px' }}>
            {t(lang, 'apiKeySavedNote')}
          </p>

          {testResult && (
            <div className={`info-banner ${testResult.ok ? 'sage' : 'amber'}`}>
              {testResult.ok ? (
                <CheckCircle2 size={17} style={{ flexShrink: 0, marginTop: 2 }} />
              ) : (
                <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 2 }} />
              )}
              <span>
                {testResult.ok
                  ? lang === 'km'
                    ? 'ភ្ជាប់ជោគជ័យ! Key របស់អ្នកដំណើរការល្អ 100%។'
                    : 'Connected! Your Gemini API key is working.'
                  : testResult.error}
              </span>
            </div>
          )}

          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={!draftKey.trim() || testing}
              onClick={handleTest}
              style={{ flex: 1 }}
            >
              {testing && <Loader2 size={15} className="spin" />}
              <span>{t(lang, 'testKeyBtn')}</span>
            </button>
            <button type="submit" id="save-api-key-btn" className="btn btn-primary" style={{ flex: 1 }}>
              {t(lang, 'saveKeyBtn')}
            </button>
          </div>
        </form>

        <div className="divider" />

        {/* Step-by-step API Key Guide */}
        <div style={{ marginBottom: 14 }}>
          <h3 style={{ margin: '0 0 6px', fontSize: 14.5, fontWeight: 700 }}>{t(lang, 'howToGetKey')}</h3>
          <ol className="step-list">
            <li>
              {lang === 'km' ? 'បើក ' : 'Open '}
              <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
                Google AI Studio API Keys
              </a>
              {lang === 'km' ? ' ហើយចូលដោយគណនី Google របស់អ្នក។' : ' and sign in with Google.'}
            </li>
            <li>
              {lang === 'km'
                ? 'ចុចប៊ូតុង "Create API key" រួចជ្រើស project ណាមួយ។'
                : 'Tap "Create API key" and pick or create a project.'}
            </li>
            <li>
              {lang === 'km'
                ? 'Copy លេខកូដ (ចាប់ផ្ដើមដោយ AIza...) មក Paste ខាងលើ ហើយចុច Save Key។'
                : 'Copy the key (starts with AIza...), paste it above, and tap Save Key.'}
            </li>
          </ol>
        </div>

        <div className="divider" />

        {/* Install on Phone Guide */}
        <div>
          <h3 style={{ margin: '0 0 6px', fontSize: 14.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Smartphone size={15} />
            <span>{t(lang, 'howToInstallPhone')}</span>
          </h3>
          <ol className="step-list">
            <li>
              <strong>iPhone (Safari):</strong>{' '}
              {lang === 'km'
                ? 'ចុចប៊ូតុង Share (សញ្ញាព្រួញឡើងលើ) → អូសចុះ → ចុច "Add to Home Screen" → Add។'
                : 'Tap the Share icon → scroll down → tap "Add to Home Screen" → Add.'}
            </li>
            <li>
              <strong>Android (Chrome):</strong>{' '}
              {lang === 'km'
                ? 'ចុចសញ្ញាចុច ៣ (⋮) នៅជ្រុងខាងលើ → ចុច "Add to Home screen" ឬ "Install app"។'
                : 'Tap the 3-dot menu (⋮) → tap "Install app" or "Add to Home screen".'}
            </li>
          </ol>
        </div>
      </div>
    </div>
  );
}
