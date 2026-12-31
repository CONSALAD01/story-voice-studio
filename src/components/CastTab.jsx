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
  Wand2,
  ChevronDown,
  ChevronUp,
  GitMerge,
} from 'lucide-react';
import {
  PREBUILT_VOICES,
  AGE_CATEGORIES,
  VOICE_DESIGN_PRESETS,
  formatVoiceShortBadge,
} from '../data/voices';
import { t } from '../data/i18n';

export default function CastTab({
  lang,
  project,
  voiceVault,
  customStudioVoices,
  testingVoiceId,
  syncingVoices,
  designingVoice,
  onUpdateSpeakerVoice,
  onAddSpeaker,
  onMergeSpeaker,
  onTestVoice,
  onSaveToVault,
  onRemoveFromVault,
  onSyncStudioVoices,
  onDesignVoice,
}) {
  const [newSpeakerName, setNewSpeakerName] = useState('');
  const [customDrafts, setCustomDrafts] = useState({});
  const [genderFilter, setGenderFilter] = useState('all'); // 'all' | 'male' | 'female'
  const [ageFilter, setAgeFilter] = useState('all'); // 'all' | 'kid' | 'teen' | 'adult' | 'elder'

  // Collapsible Age Voice Designer (Kid 5-10 / Teen 13-19 / Adult 40-50 / Elder 60-75, Male & Female)
  const [showDesigner, setShowDesigner] = useState(false);
  const [designAge, setDesignAge] = useState('kid');
  const [designGender, setDesignGender] = useState('male');
  const [designName, setDesignName] = useState(VOICE_DESIGN_PRESETS[0].displayName);
  const [designPrompt, setDesignPrompt] = useState(VOICE_DESIGN_PRESETS[0].prompt);
  const [assignTarget, setAssignTarget] = useState('');

  const castEntries = Object.values(project.cast || {});
  const vaultEntries = Object.entries(voiceVault || {});

  const selectDesignerPreset = (nextAge, nextGender) => {
    setDesignAge(nextAge);
    setDesignGender(nextGender);
    const preset = VOICE_DESIGN_PRESETS.find(
      (p) => p.ageGroup === nextAge && p.gender === nextGender
    );
    if (preset) {
      setDesignName(preset.displayName);
      setDesignPrompt(preset.prompt);
    }
  };

  const matchesFilters = (v) => {
    if (genderFilter !== 'all' && v.gender && v.gender !== genderFilter) {
      return false;
    }
    if (ageFilter !== 'all') {
      if (v.isCustom) {
        return v.ageGroup === ageFilter;
      }
      if (ageFilter === 'teen') return v.ageGroup === 'teen';
      if (ageFilter === 'adult') return v.ageGroup === 'adult';
      if (ageFilter === 'elder') return v.ageTag?.includes('40–50');
      if (ageFilter === 'kid') return v.ageGroup === 'teen';
    }
    return true;
  };

  const filteredCustomVoices = customStudioVoices.filter(matchesFilters);
  const filteredPrebuiltVoices = PREBUILT_VOICES.filter(matchesFilters);

  const handleAddSpeaker = (e) => {
    e.preventDefault();
    const trimmed = newSpeakerName.trim();
    if (!trimmed) return;
    onAddSpeaker(trimmed);
    setNewSpeakerName('');
  };

  const handleCreateCustomVoice = async (e) => {
    e.preventDefault();
    if (!onDesignVoice || !designPrompt.trim()) return;
    const targetSpeaker = assignTarget || castEntries[0]?.name || '';
    await onDesignVoice({
      displayName: designName.trim() || `${designAge} ${designGender}`,
      gender: designGender,
      ageGroup: designAge,
      prompt: designPrompt.trim(),
      assignToSpeaker: targetSpeaker,
    });
  };

  return (
    <section aria-label="Character Cast and Voice Vault">
      <div className="page-header">
        <h1>{t(lang, 'castTitle')}</h1>
        <p>{t(lang, 'castSubtitle')}</p>
      </div>

      {/* Sync AI Studio Custom Voices */}
      <div
        className="panel"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ fontSize: 13.5, color: 'var(--ink-secondary)' }}>
          <strong>{customStudioVoices.length}</strong>{' '}
          {lang === 'km'
            ? 'សំឡេងផ្ទាល់ខ្លួន (Kid / Elder / Cloned) ពី AI Studio'
            : 'custom voices (Kid / Elder / Designed) synced'}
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

      {/* Collapsible Age Voice Designer (Kid 5-10 / Teen / Adult 40-50 / Elder 60-75, Male & Female) */}
      <div className="panel" style={{ background: 'var(--bg-surface)' }}>
        <button
          type="button"
          id="toggle-voice-designer-btn"
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            background: 'none',
            border: 'none',
            padding: 0,
            cursor: 'pointer',
            textAlign: 'left',
          }}
          onClick={() => setShowDesigner((prev) => !prev)}
        >
          <span className="panel-title" style={{ margin: 0 }}>
            <Wand2 size={16} color="var(--accent)" />
            <span>
              {lang === 'km'
                ? 'បង្កើតសំឡេងតាមវ័យ (Kid / Teen / Adult / Elder)'
                : 'Design Voice by Age (Kid / Teen / Adult / Elder)'}
            </span>
          </span>
          {showDesigner ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>

        {showDesigner && (
          <form onSubmit={handleCreateCustomVoice} style={{ marginTop: 12 }}>
            <p style={{ fontSize: 12.5, color: 'var(--ink-secondary)', margin: '0 0 10px', lineHeight: 1.5 }}>
              {lang === 'km'
                ? 'ជ្រើសវ័យ + ភេទ (ប្រុស ឬ ស្រី) រួចចុចបង្កើត — Google នឹងរក្សាទុកសំឡេងនោះឲ្យអ្នកប្រើបានគ្រប់រឿង (ខ្មែរ & អង់គ្លេស)!'
                : 'Pick an age category + Male/Female and tap Design — Google saves this custom voice permanently for Khmer & English!'}
            </p>

            <span className="field-label">{lang === 'km' ? '១. ជ្រើសវ័យ (Age Category)' : '1. Age Category'}</span>
            <div className="chip-row" style={{ marginBottom: 10 }}>
              {AGE_CATEGORIES.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  className={`chip ${designAge === a.id ? 'active' : ''}`}
                  onClick={() => selectDesignerPreset(a.id, designGender)}
                >
                  {lang === 'km' ? a.labelKm : a.label}
                </button>
              ))}
            </div>

            <span className="field-label">{lang === 'km' ? '២. ជ្រើសភេទ (Gender)' : '2. Gender'}</span>
            <div className="chip-row" style={{ marginBottom: 10 }}>
              <button
                type="button"
                className={`chip ${designGender === 'male' ? 'active' : ''}`}
                onClick={() => selectDesignerPreset(designAge, 'male')}
              >
                ♂ {lang === 'km' ? 'ប្រុស (Male)' : 'Male'}
              </button>
              <button
                type="button"
                className={`chip ${designGender === 'female' ? 'active' : ''}`}
                onClick={() => selectDesignerPreset(designAge, 'female')}
              >
                ♀ {lang === 'km' ? 'ស្រី (Female)' : 'Female'}
              </button>
            </div>

            <span className="field-label">{lang === 'km' ? '៣. ឈ្មោះសំឡេង' : '3. Voice Name'}</span>
            <input
              type="text"
              className="input"
              style={{ marginBottom: 8 }}
              value={designName}
              onChange={(e) => setDesignName(e.target.value)}
              placeholder="e.g. Kid Boy (7 yrs), Elder Grandfather (68 yrs)"
            />

            <span className="field-label">
              {lang === 'km' ? '៤. បរិយាយលក្ខណៈសំឡេង (English)' : '4. Voice Description'}
            </span>
            <textarea
              className="textarea"
              rows={2}
              style={{ marginBottom: 10, fontSize: 13 }}
              value={designPrompt}
              onChange={(e) => setDesignPrompt(e.target.value)}
            />

            {castEntries.length > 0 && (
              <div style={{ marginBottom: 10 }}>
                <span className="field-label">
                  {lang === 'km' ? 'ដាក់ឲ្យតួអង្គភ្លាមៗ (ជម្រើស)' : 'Assign immediately to speaker'}
                </span>
                <select
                  className="select"
                  value={assignTarget || castEntries[0]?.name || ''}
                  onChange={(e) => setAssignTarget(e.target.value)}
                >
                  {castEntries.map((sp) => (
                    <option key={sp.name} value={sp.name}>
                      {sp.name}
                    </option>
                  ))}
                  <option value="">
                    {lang === 'km' ? '— គ្រាន់តែរក្សាទុក (មិនទាន់ដាក់ឲ្យតួ) —' : '— Save only (do not assign yet) —'}
                  </option>
                </select>
              </div>
            )}

            <button
              type="submit"
              id="create-designed-voice-btn"
              className="btn btn-primary btn-block"
              disabled={designingVoice || !designPrompt.trim()}
            >
              {designingVoice ? <Loader2 size={16} className="spin" /> : <Wand2 size={16} />}
              <span>
                {designingVoice
                  ? lang === 'km'
                    ? 'កំពុងបង្កើតសំឡេង...'
                    : 'Designing voice...'
                  : lang === 'km'
                    ? 'បង្កើត & ស្តាប់សាកល្បង'
                    : 'Design & Preview Voice'}
              </span>
            </button>
          </form>
        )}
      </div>

      {/* Filter Bar (Gender + Age Category) */}
      <div className="panel" style={{ padding: '12px 14px' }}>
        <div className="chip-row" style={{ marginBottom: 8 }}>
          <button
            type="button"
            className={`chip ${genderFilter === 'all' ? 'active' : ''}`}
            onClick={() => setGenderFilter('all')}
          >
            {lang === 'km' ? 'ភេទទាំងអស់ (30)' : 'All Genders (30)'}
          </button>
          <button
            type="button"
            className={`chip ${genderFilter === 'male' ? 'active' : ''}`}
            onClick={() => setGenderFilter('male')}
          >
            ♂ {lang === 'km' ? 'ប្រុស (16)' : 'Male (16)'}
          </button>
          <button
            type="button"
            className={`chip ${genderFilter === 'female' ? 'active' : ''}`}
            onClick={() => setGenderFilter('female')}
          >
            ♀ {lang === 'km' ? 'ស្រី (14)' : 'Female (14)'}
          </button>
        </div>

        <div className="chip-row">
          <button
            type="button"
            className={`chip ${ageFilter === 'all' ? 'active' : ''}`}
            onClick={() => setAgeFilter('all')}
          >
            {lang === 'km' ? 'គ្រប់វ័យ' : 'All Ages'}
          </button>
          {AGE_CATEGORIES.map((a) => (
            <button
              key={a.id}
              type="button"
              className={`chip ${ageFilter === a.id ? 'active' : ''}`}
              onClick={() => setAgeFilter(a.id)}
            >
              {lang === 'km' ? a.shortKm : a.short}
            </button>
          ))}
        </div>

        {(ageFilter === 'kid' || ageFilter === 'elder') && filteredCustomVoices.length === 0 && (
          <div style={{ marginTop: 8, fontSize: 12, color: 'var(--ink-secondary)' }}>
            {lang === 'km'
              ? 'ព័ត៌មាន៖ សំឡេង 30 ដើមមានតែវ័យយុវវ័យ–ពេញវ័យ។ ចុច "បង្កើតសំឡេងតាមវ័យ" ខាងលើ ដើម្បីបង្កើតសំឡេងក្មេង (5–10 ឆ្នាំ) ឬ មនុស្សចាស់ (60–75 ឆ្នាំ) ពិតៗ!'
              : 'Tip: Prebuilt voices cover Teen–Adult (13–50). Open "Design Voice by Age" above to generate authentic Kid (5–10) or Elder (60–75) voices!'}
          </div>
        )}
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

          const activePrebuiltMissingFromFilter =
            !isCustomVoice &&
            !filteredPrebuiltVoices.some((v) => v.id === speaker.voice) &&
            PREBUILT_VOICES.find((v) => v.id === speaker.voice);

          const activeCustomMissingFromFilter =
            isCustomVoice &&
            !filteredCustomVoices.some((v) => v.id === speaker.voice) &&
            customStudioVoices.find((v) => v.id === speaker.voice);

          return (
            <div key={speaker.name} className="cast-card">
              <div className="cast-card-head">
                <div>
                  <div className="cast-name">
                    {speaker.name}{' '}
                    <span className="voice-mini-tag" style={{ marginLeft: 4 }}>
                      {formatVoiceShortBadge(speaker.voice, customStudioVoices)}
                    </span>
                  </div>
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
                  value={
                    isCustomVoice && !customStudioVoices.some((v) => v.id === speaker.voice)
                      ? '__custom__'
                      : speaker.voice
                  }
                  onChange={(e) => {
                    if (e.target.value !== '__custom__') {
                      onUpdateSpeakerVoice(speaker.name, e.target.value);
                    }
                  }}
                >
                  {activeCustomMissingFromFilter && (
                    <option value={activeCustomMissingFromFilter.id}>
                      ★ {activeCustomMissingFromFilter.gender === 'female' ? '♀' : '♂'}{' '}
                      {activeCustomMissingFromFilter.displayName} ({activeCustomMissingFromFilter.ageGroup})
                    </option>
                  )}
                  {activePrebuiltMissingFromFilter && (
                    <option value={activePrebuiltMissingFromFilter.id}>
                      {activePrebuiltMissingFromFilter.gender === 'female' ? '♀' : '♂'}{' '}
                      {activePrebuiltMissingFromFilter.id} — {activePrebuiltMissingFromFilter.ageTag} ·{' '}
                      {activePrebuiltMissingFromFilter.trait}
                    </option>
                  )}
                  {filteredCustomVoices.length > 0 && (
                    <optgroup label={lang === 'km' ? 'សំឡេងផ្ទាល់ខ្លួន (Kid / Elder / Designed)' : 'My Designed & Cloned Voices'}>
                      {filteredCustomVoices.map((cv) => (
                        <option key={cv.id} value={cv.id}>
                          ★ {cv.gender === 'female' ? '♀' : cv.gender === 'male' ? '♂' : ''} {cv.displayName} (
                          {cv.ageGroup || cv.trait})
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup
                    label={
                      lang === 'km'
                        ? `សំឡេង Studio (${filteredPrebuiltVoices.length})`
                        : `Gemini 3.8 Studio Voices (${filteredPrebuiltVoices.length})`
                    }
                  >
                    {filteredPrebuiltVoices.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.gender === 'female' ? '♀' : '♂'} {v.id} — {v.ageTag} · {v.trait} ({v.bestFor})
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

              {/* 1-Tap Merge Duplicate / First-Person Speaker */}
              {onMergeSpeaker && castEntries.length >= 2 && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    marginTop: 8,
                    paddingTop: 8,
                    borderTop: '1px dashed var(--border-hairline)',
                  }}
                >
                  <GitMerge size={13} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                  <span style={{ fontSize: 12, color: 'var(--ink-secondary)', whiteSpace: 'nowrap' }}>
                    {lang === 'km' ? 'រួមតួនេះចូលទៅ៖' : 'Merge into:'}
                  </span>
                  <select
                    className="select"
                    style={{ fontSize: 12, padding: '4px 8px', height: 30 }}
                    defaultValue=""
                    onChange={(e) => {
                      const target = e.target.value;
                      if (target) {
                        onMergeSpeaker(speaker.name, target);
                        e.target.value = '';
                      }
                    }}
                  >
                    <option value="">
                      {lang === 'km' ? '— ជ្រើសតួអង្គដើម្បីរួមបញ្ចូលគ្នា —' : '— Pick speaker to merge into —'}
                    </option>
                    {castEntries
                      .filter((other) => other.name !== speaker.name)
                      .map((other) => (
                        <option key={other.name} value={other.name}>
                          {other.name} ({formatVoiceShortBadge(other.voice, customStudioVoices)})
                        </option>
                      ))}
                  </select>
                </div>
              )}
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
          placeholder={
            lang === 'km'
              ? 'បន្ថែមឈ្មោះតួអង្គថ្មី (ឧ. Kid, Grandpa, Hero)...'
              : 'Add new speaker (e.g. Kid, Grandpa, Hero)...'
          }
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
                    Voice: <strong>{formatVoiceShortBadge(item.voice, customStudioVoices)}</strong>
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
