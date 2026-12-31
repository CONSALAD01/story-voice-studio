import { useState } from 'react';
import {
  Volume2,
  Bookmark,
  BookmarkCheck,
  RefreshCw,
  Plus,
  Trash2,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { PREBUILT_VOICES } from '../data/voices';
import { t } from '../data/i18n';

export default function CastTab({
  lang,
  project,
  voiceVault,
  customStudioVoices,
  testingVoiceId,
  syncingVoices,
  onUpdateSpeakerVoice,
  onAddSpeaker,
  onTestVoice,
  onSaveToVault,
  onRemoveFromVault,
  onSyncStudioVoices,
}) {
  const [newSpeakerName, setNewSpeakerName] = useState('');
  const [customDrafts, setCustomDrafts] = useState({});

  const castEntries = Object.values(project.cast || {});
  const vaultEntries = Object.entries(voiceVault || {});

  const handleAddSpeaker = (e) => {
    e.preventDefault();
    const trimmed = newSpeakerName.trim();
    if (!trimmed) return;
    onAddSpeaker(trimmed);
    setNewSpeakerName('');
  };

  return (
    <section aria-label="Character Cast and Voice Vault">
      <div className="page-header">
        <h1>{t(lang, 'castTitle')}</h1>
        <p>{t(lang, 'castSubtitle')}</p>
      </div>

      {/* Sync AI Studio Custom Voices */}
      <div className="panel" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ fontSize: 13.5, color: 'var(--ink-secondary)' }}>
          <strong>{customStudioVoices.length}</strong>{' '}
          {lang === 'km'
            ? 'សំឡេងផ្ទាល់ខ្លួន (Voice Design / Cloned) ពី AI Studio'
            : 'custom voices synced from AI Studio'}
        </div>
        <button
          type="button"
          id="sync-voices-btn"
          className="btn btn-sm btn-secondary"
          disabled={syncingVoices}
          onClick={onSyncStudioVoices}
        >
          {syncingVoices ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}
          <span>{t(lang, 'loadAiStudioVoices')}</span>
        </button>
      </div>

      {/* Project Speakers */}
      <div className="panel-header" style={{ marginTop: 18 }}>
        <h2 className="panel-title">{t(lang, 'projectCast')}</h2>
      </div>

      {castEntries.length === 0 ? (
        <div className="panel" style={{ color: 'var(--ink-secondary)', fontSize: 14 }}>
          {lang === 'km'
            ? 'មិនទាន់មានតួអង្គនៅឡើយទេ។ បញ្ចូល Script ឬបន្ថែមតួអង្គថ្មីខាងក្រោម។'
            : 'No speakers yet. Import a script or add a character below.'}
        </div>
      ) : (
        castEntries.map((speaker) => {
          const vaultKey = speaker.name.toLowerCase();
          const isSaved = voiceVault[vaultKey]?.voice === speaker.voice;
          const isTesting = testingVoiceId === speaker.voice;
          const isCustomVoice =
            speaker.voice.startsWith('voice_') || speaker.voice.startsWith('voicekey_');

          return (
            <div key={speaker.name} className="cast-card">
              <div className="cast-card-head">
                <div>
                  <div className="cast-name">{speaker.name}</div>
                  {speaker.role && <div className="cast-role">{speaker.role}</div>}
                </div>

                <button
                  type="button"
                  className={`btn btn-sm ${isSaved ? 'btn-sage' : 'btn-subtle'}`}
                  onClick={() => onSaveToVault(speaker.name, speaker.voice, speaker.role)}
                >
                  {isSaved ? <BookmarkCheck size={14} /> : <Bookmark size={14} />}
                  <span>{isSaved ? t(lang, 'savedInVault') : t(lang, 'saveToVault')}</span>
                </button>
              </div>

              <div className="cast-row">
                <select
                  className="select"
                  value={isCustomVoice && !customStudioVoices.some((v) => v.id === speaker.voice) ? '__custom__' : speaker.voice}
                  onChange={(e) => {
                    if (e.target.value !== '__custom__') {
                      onUpdateSpeakerVoice(speaker.name, e.target.value);
                    }
                  }}
                >
                  {customStudioVoices.length > 0 && (
                    <optgroup label="My AI Studio Voices">
                      {customStudioVoices.map((cv) => (
                        <option key={cv.id} value={cv.id}>
                          ★ {cv.displayName} ({cv.trait})
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup label="30 Gemini 3.8 Studio Voices">
                    {PREBUILT_VOICES.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.id} — {v.trait} ({v.bestFor})
                      </option>
                    ))}
                  </optgroup>
                  {isCustomVoice && !customStudioVoices.some((v) => v.id === speaker.voice) && (
                    <option value="__custom__">Custom ID: {speaker.voice}</option>
                  )}
                </select>

                <button
                  type="button"
                  className="btn btn-sm btn-secondary"
                  disabled={isTesting}
                  onClick={() => onTestVoice(speaker.voice, speaker.name)}
                >
                  {isTesting ? <Loader2 size={14} className="spin" /> : <Volume2 size={14} />}
                  <span>{t(lang, 'testVoice')}</span>
                </button>
              </div>

              {/* Optional Custom voice_... ID Paste */}
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  type="text"
                  className="input"
                  style={{ fontSize: 12.5, padding: '7px 10px' }}
                  value={customDrafts[speaker.name] ?? (isCustomVoice ? speaker.voice : '')}
                  onChange={(e) =>
                    setCustomDrafts((prev) => ({ ...prev, [speaker.name]: e.target.value }))
                  }
                  placeholder={t(lang, 'customVoicePlaceholder')}
                />
                {customDrafts[speaker.name]?.trim() &&
                  customDrafts[speaker.name].trim() !== speaker.voice && (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => onUpdateSpeakerVoice(speaker.name, customDrafts[speaker.name].trim())}
                    >
                      Apply
                    </button>
                  )}
              </div>
            </div>
          );
        })
      )}

      {/* Add New Speaker */}
      <form onSubmit={handleAddSpeaker} className="panel" style={{ display: 'flex', gap: 8 }}>
        <input
          type="text"
          className="input"
          value={newSpeakerName}
          onChange={(e) => setNewSpeakerName(e.target.value)}
          placeholder={lang === 'km' ? 'បន្ថែមឈ្មោះតួអង្គថ្មី (ឧ. Hero, Teacher)...' : 'Add new speaker (e.g. Hero, Teacher)...'}
        />
        <button type="submit" className="btn btn-primary" disabled={!newSpeakerName.trim()}>
          <Plus size={16} />
          <span>{lang === 'km' ? 'បន្ថែម' : 'Add'}</span>
        </button>
      </form>

      {/* Saved Series Voice Vault */}
      {vaultEntries.length > 0 && (
        <div style={{ marginTop: 22 }}>
          <div className="panel-header">
            <h2 className="panel-title">
              <Sparkles size={15} />
              <span>{t(lang, 'savedVault')}</span>
            </h2>
          </div>

          <div className="panel" style={{ padding: 10 }}>
            {vaultEntries.map(([key, item]) => (
              <div
                key={key}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 6px',
                  borderBottom: '1px solid var(--border-hairline)',
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>{item.name}</div>
                  <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                    Voice: <strong>{item.voice}</strong>
                  </div>
                </div>
                <button
                  type="button"
                  className="icon-btn btn-danger-ghost"
                  onClick={() => onRemoveFromVault(key)}
                  title="Remove from vault"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
