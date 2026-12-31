import { useState } from 'react';
import {
  X,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Smartphone,
  KeyRound,
  Cloud,
  Sparkles,
  LogOut,
} from 'lucide-react';
import { testApiKey } from '../services/geminiClient';
import { formatStorageQuota } from '../services/googleDrive';
import { t } from '../data/i18n';

export default function SettingsModal({
  lang,
  settings,
  driveSession,
  onUpdateSettings,
  onConnectDrive,
  onDisconnectDrive,
  onClose,
}) {
  const [draftKey, setDraftKey] = useState(settings.apiKey || '');
  const [draftClientId, setDraftClientId] = useState(settings.googleDriveClientId || '');
  const [draftPronunciation, setDraftPronunciation] = useState(
    settings.pronunciationRules ?? 'វិទូ = វិតូ'
  );
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [connectingDrive, setConnectingDrive] = useState(false);

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await testApiKey(draftKey.trim());
    setTestResult(res);
    setTesting(false);
  };

  const handleSave = (e) => {
    e.preventDefault();
    onUpdateSettings({
      apiKey: draftKey.trim(),
      googleDriveClientId: draftClientId.trim(),
      pronunciationRules: draftPronunciation,
    });
    onClose();
  };

  const handleConnectDriveClick = async () => {
    const cid = draftClientId.trim();
    if (!cid) return;
    onUpdateSettings({ googleDriveClientId: cid });
    setConnectingDrive(true);
    try {
      await onConnectDrive(cid);
    } finally {
      setConnectingDrive(false);
    }
  };

  const quotaText = formatStorageQuota(driveSession?.storageQuota);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
      onClick={onClose}
    >
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2 id="settings-title">{t(lang, 'settingsTitle')}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSave}>
          {/* 1. Gemini API Key */}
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
          <p style={{ fontSize: 12.5, color: 'var(--ink-secondary)', margin: '7px 0 10px' }}>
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

          <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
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

          <div className="divider" />

          {/* 2. Audio Quality, Download Folder Mode & Khmer Pronunciation Fix */}
          <h3
            style={{
              margin: '0 0 10px',
              fontSize: 14.5,
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Sparkles size={15} />
            <span>{lang === 'km' ? 'គុណភាពសំឡេង, ការទាញយក និងភាសាខ្មែរ' : 'Voice, Downloads & Khmer Pronunciation'}</span>
          </h3>

          <label
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 9,
              fontSize: 13.5,
              cursor: 'pointer',
              marginBottom: 12,
            }}
          >
            <input
              type="checkbox"
              style={{ marginTop: 4 }}
              checked={settings.smartBilingualSplit !== false}
              onChange={(e) => onUpdateSettings({ smartBilingualSplit: e.target.checked })}
            />
            <span>
              <strong>
                {lang === 'km'
                  ? 'បំបែកភាសាអង់គ្លេស ↔ ខ្មែរ ស្វ័យប្រវត្តិ (ណែនាំ)'
                  : 'Smart English ↔ Khmer Auto-Split (Recommended)'}
              </strong>
              <br />
              <span style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                {lang === 'km'
                  ? 'ពេលជួរតែមួយមានទាំងអង់គ្លេស និងខ្មែរ ប្រព័ន្ធនឹងបង្កើតផ្នែកខ្មែរដាច់ដោយឡែកជាសំឡេងខ្មែរពិតៗ រួចតភ្ជាប់គ្នាវិញ ដើម្បីឲ្យភាសាខ្មែរច្បាស់ 100%។'
                  : 'Synthesizes English and Khmer portions cleanly with native pronunciation and stitches them seamlessly so Khmer never sounds accented.'}
              </span>
            </span>
          </label>

          <span className="field-label">{lang === 'km' ? 'ទម្រង់ឯកសារសំឡេង' : 'Audio File Format'}</span>
          <div className="chip-row" style={{ marginBottom: 12 }}>
            <button
              type="button"
              className={`chip ${(settings.audioFormat || 'mp3') === 'mp3' ? 'active' : ''}`}
              onClick={() => onUpdateSettings({ audioFormat: 'mp3' })}
            >
              MP3 (Default)
            </button>
            <button
              type="button"
              className={`chip ${settings.audioFormat === 'wav' ? 'active' : ''}`}
              onClick={() => onUpdateSettings({ audioFormat: 'wav' })}
            >
              WAV (Lossless)
            </button>
          </div>

          <span className="field-label">
            {lang === 'km' ? 'វិធីរក្សាទុកពេលចុចទាញយក (Download Mode)' : 'Download Save Mode'}
          </span>
          <div className="chip-row" style={{ marginBottom: 6 }}>
            <button
              type="button"
              id="download-mode-picker-btn"
              className={`chip ${(settings.downloadMode || 'picker') === 'picker' ? 'active' : ''}`}
              onClick={() => onUpdateSettings({ downloadMode: 'picker' })}
            >
              📁 {lang === 'km' ? 'រើស Folder / Share ទៅ CapCut' : 'Pick Folder / Share Sheet'}
            </button>
            <button
              type="button"
              id="download-mode-instant-btn"
              className={`chip ${settings.downloadMode === 'instant' ? 'active' : ''}`}
              onClick={() => onUpdateSettings({ downloadMode: 'instant' })}
            >
              ⬇️ {lang === 'km' ? 'ទាញយកភ្លាម (Downloads)' : 'Instant Download'}
            </button>
          </div>
          <p style={{ fontSize: 12, color: 'var(--ink-secondary)', margin: '0 0 12px', lineHeight: 1.5 }}>
            {lang === 'km'
              ? 'លើទូរស័ព្ទ៖ បើកផ្ទាំង Share ឲ្យអ្នករើស Save to Files/Folder ឬផ្ញើចូល CapCut ផ្ទាល់! (គន្លឹះ Chrome Android៖ Settings → Downloads → បើក "Ask where to save files")'
              : 'On phone: opens native Share / Save-to-Folder or direct CapCut send. On PC: opens Save As folder picker.'}
          </p>

          <label className="field-label" htmlFor="pronunciation-rules-input">
            {lang === 'km'
              ? 'ជួសពាក្យអានខ្មែរ (Khmer Pronunciation Fix)'
              : 'Khmer Pronunciation Fix Dictionary'}
          </label>
          <textarea
            id="pronunciation-rules-input"
            className="textarea"
            rows={3}
            style={{ minHeight: 74, fontSize: 13.5 }}
            value={draftPronunciation}
            onChange={(e) => {
              setDraftPronunciation(e.target.value);
              onUpdateSettings({ pronunciationRules: e.target.value });
            }}
            placeholder={'វិទូ = វិតូ\nគិរីរម្យ = គិរីរំ'}
          />
          <p style={{ fontSize: 12, color: 'var(--ink-secondary)', margin: '5px 0 0', lineHeight: 1.5 }}>
            {lang === 'km'
              ? 'ដាក់ 1 ពាក្យក្នុង 1 ជួរ (ឧ. វិទូ = វិតូ) — កែតែសំឡេងពេល AI អានប៉ុណ្ណោះ ឯអក្សរក្នុង Script និង Subtitle .srt នៅរក្សាអក្ខរាវិរុទ្ធដើមដដែល!'
              : 'One rule per line (e.g. វិទូ = វិតូ). Applied silently when generating TTS only; your script and .srt subtitles keep the original spelling.'}
          </p>

          <div className="divider" />

          {/* 3. Google Drive 5 TB Cloud Storage */}
          <h3
            style={{
              margin: '0 0 8px',
              fontSize: 14.5,
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Cloud size={15} />
            <span>
              {lang === 'km'
                ? 'រក្សាទុកក្នុង Google Drive (5 TB Storage)'
                : 'Google Drive Cloud Backup (5 TB Storage)'}
            </span>
          </h3>

          {driveSession ? (
            <div className="info-banner sage" style={{ alignItems: 'center' }}>
              <div style={{ flex: 1 }}>
                <strong>{driveSession.user?.emailAddress || t(lang, 'driveConnected')}</strong>
                {quotaText && <div style={{ fontSize: 12 }}>Storage: {quotaText}</div>}
              </div>
              <button type="button" className="btn btn-sm btn-secondary" onClick={onDisconnectDrive}>
                <LogOut size={13} />
                <span>{lang === 'km' ? 'ផ្ដាច់' : 'Disconnect'}</span>
              </button>
            </div>
          ) : (
            <>
              <label className="field-label" htmlFor="drive-client-id-input">
                Google OAuth Client ID ({lang === 'km' ? 'ហ្វ្រី មិនបាច់ដាក់កាត' : 'Free, No Billing'})
              </label>
              <input
                id="drive-client-id-input"
                type="text"
                className="input"
                value={draftClientId}
                onChange={(e) => setDraftClientId(e.target.value)}
                placeholder="123456789-xxxx.apps.googleusercontent.com"
                autoComplete="off"
                spellCheck="false"
              />
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <button
                  type="button"
                  className="btn btn-sage btn-block"
                  disabled={!draftClientId.trim() || connectingDrive}
                  onClick={handleConnectDriveClick}
                >
                  {connectingDrive ? <Loader2 size={15} className="spin" /> : <Cloud size={15} />}
                  <span>{t(lang, 'connectDrive')}</span>
                </button>
              </div>
            </>
          )}

          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 13,
              marginTop: 10,
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={Boolean(settings.googleDriveAutoBackup)}
              onChange={(e) => onUpdateSettings({ googleDriveAutoBackup: e.target.checked })}
            />
            <span>
              {lang === 'km'
                ? 'ផ្ញើ Master MP3 ចូល Google Drive ស្វ័យប្រវត្តិពេលផ្គុំរួច (ពេលភ្ជាប់ Drive)'
                : 'Auto-backup Master MP3 to Drive whenever combined (when connected)'}
            </span>
          </label>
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
          <h3
            style={{
              margin: '0 0 6px',
              fontSize: 14.5,
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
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
