import { useState } from 'react';
import {
  Play,
  Square,
  RefreshCw,
  Wand2,
  Download,
  Plus,
  Trash2,
  ChevronDown,
  ChevronUp,
  ArrowUp,
  ArrowDown,
  Loader2,
  Sliders,
  Volume2,
  Layers,
  X,
} from 'lucide-react';
import {
  INLINE_VOCAL_TAGS,
  STYLE_PRESETS,
  TTS_MODELS,
  PREBUILT_VOICES,
  getVoiceMeta,
  pickVoiceByPreference,
  formatVoiceShortBadge,
} from '../data/voices';
import { t } from '../data/i18n';

export default function StudioTab({
  lang,
  project,
  customStudioVoices = [],
  ttsModel,
  audioFormat,
  studioError,
  onClearStudioError,
  onChangeTtsModel,
  onUpdateSpeakerVoice,
  playingLineId,
  generatingLineIds,
  batchProgress,
  quickMerging,
  onPlayLine,
  onGenerateLine,
  onDownloadLine,
  onQuickMergeDownload,
  onBatchGenerate,
  onStopBatch,
  onUpdateLine,
  onAddLine,
  onDeleteLine,
  onMoveLine,
  onAddScene,
  onUpdateSceneTitle,
  onDeleteScene,
  onGoToImport,
}) {
  const [expandedLineId, setExpandedLineId] = useState(null);
  const [quickVoiceTarget, setQuickVoiceTarget] = useState(null); // { lineId, speaker }

  const scenes = project.scenes || [];
  const allLines = scenes.flatMap((s) => s.lines || []);
  const voicedCount = allLines.filter((l) => l.hasAudio).length;
  const missingCount = allLines.length - voicedCount;
  const castNames = Object.keys(project.cast || {});
  const extLabel = audioFormat === 'wav' ? 'WAV' : 'MP3';

  if (scenes.length === 0) {
    return (
      <div className="empty-state">
        <Volume2 size={36} color="var(--ink-muted)" />
        <h3>{t(lang, 'studioEmptyTitle')}</h3>
        <p>{t(lang, 'studioEmptyDesc')}</p>
        <button type="button" className="btn btn-primary" onClick={onGoToImport}>
          {t(lang, 'goToImport')}
        </button>
      </div>
    );
  }

  const insertTag = (sceneId, line, tag) => {
    const nextText = line.text.trim() ? `${line.text.trim()} ${tag}` : tag;
    onUpdateLine(sceneId, line.id, { text: nextText });
  };

  return (
    <section aria-label="Voice Studio">
      {/* Sticky Batch & Quick Merge Control Bar */}
      <div className="batch-bar">
        <div className="batch-bar-top">
          <div className="batch-stats">
            <span>
              <strong>{voicedCount}</strong> / {allLines.length} {t(lang, 'readyLines')}
            </span>
            <select
              aria-label="TTS Model"
              className="speaker-select"
              style={{ fontSize: 12, maxWidth: 148 }}
              value={ttsModel}
              onChange={(e) => onChangeTtsModel(e.target.value)}
            >
              {TTS_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id === 'gemini-3.8-flash-tts' ? '3.8 Flash TTS' : '3.8 Flash-Lite'}
                </option>
              ))}
            </select>
          </div>

          <div className="batch-actions">
            {batchProgress ? (
              <button type="button" className="btn btn-sm btn-secondary" onClick={onStopBatch}>
                <Square size={13} />
                <span>
                  {t(lang, 'stopBatch')} ({batchProgress.done}/{batchProgress.total})
                </span>
              </button>
            ) : (
              <>
                {missingCount > 0 && (
                  <button
                    type="button"
                    id="generate-missing-btn"
                    className="btn btn-sm btn-primary"
                    onClick={() => onBatchGenerate('missing')}
                  >
                    <Wand2 size={14} />
                    <span>
                      {t(lang, 'generateMissing')} ({missingCount})
                    </span>
                  </button>
                )}
                {voicedCount > 0 && (
                  <button
                    type="button"
                    id="studio-quick-merge-btn"
                    className="btn btn-sm btn-sage"
                    disabled={quickMerging}
                    onClick={onQuickMergeDownload}
                    title="Combine all voiced lines and download immediately"
                  >
                    {quickMerging ? <Loader2 size={14} className="spin" /> : <Layers size={14} />}
                    <span>
                      {quickMerging
                        ? t(lang, 'mergingAudio')
                        : audioFormat === 'wav'
                          ? t(lang, 'mergeAndDownloadWav')
                          : t(lang, 'mergeAndDownload')}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  id="generate-all-btn"
                  className="btn btn-sm btn-secondary"
                  onClick={() => onBatchGenerate('all')}
                >
                  <RefreshCw size={13} />
                  <span>{t(lang, 'generateAll')}</span>
                </button>
              </>
            )}
          </div>
        </div>

        {batchProgress && (
          <>
            {batchProgress.statusText && (
              <div
                style={{
                  marginTop: 8,
                  fontSize: 12.5,
                  fontWeight: 600,
                  color: 'var(--amber)',
                }}
              >
                {batchProgress.statusText}
              </div>
            )}
            <div className="progress-track">
              <div
                className="progress-fill"
                style={{
                  width: `${Math.round((batchProgress.done / Math.max(1, batchProgress.total)) * 100)}%`,
                }}
              />
            </div>
          </>
        )}
      </div>

      {studioError && (
        <div className="info-banner amber" role="alert" style={{ alignItems: 'flex-start' }}>
          <div style={{ flex: 1, wordBreak: 'break-word' }}>
            <strong>{lang === 'km' ? 'សារ Error ពី Google API៖ ' : 'Google API Error: '}</strong>
            {studioError}
          </div>
          <button
            type="button"
            className="icon-btn"
            style={{ width: 28, height: 28 }}
            onClick={onClearStudioError}
            aria-label="Dismiss error"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Scenes & Line Cards */}
      {scenes.map((scene, sIdx) => (
        <div key={scene.id} className="scene-block">
          <div className="scene-header">
            <div className="scene-title-group" style={{ flex: 1 }}>
              <span className="scene-badge">S{String(sIdx + 1).padStart(2, '0')}</span>
              <input
                type="text"
                className="scene-name"
                style={{
                  border: 'none',
                  background: 'transparent',
                  padding: '2px 4px',
                  width: '100%',
                }}
                value={scene.title}
                onChange={(e) => onUpdateSceneTitle(scene.id, e.target.value)}
                aria-label={`Scene ${sIdx + 1} title`}
              />
            </div>

            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="btn btn-sm btn-subtle"
                onClick={() => onAddLine(scene.id)}
              >
                <Plus size={14} />
                <span>{t(lang, 'addLine')}</span>
              </button>
              {scenes.length > 1 && (
                <button
                  type="button"
                  className="icon-btn btn-danger-ghost"
                  title="Delete scene"
                  onClick={() => onDeleteScene(scene.id)}
                >
                  <Trash2 size={15} />
                </button>
              )}
            </div>
          </div>

          {scene.mood && <div className="scene-mood">{scene.mood}</div>}

          {(scene.lines || []).map((line, lIdx) => {
            const isPlaying = playingLineId === line.id;
            const isGenerating = generatingLineIds.has(line.id);
            const isExpanded = expandedLineId === line.id;
            const isMulti = Boolean(line.isMultiSpeaker && Array.isArray(line.speakers) && line.speakers.length >= 2);
            const cardSpeakers = isMulti ? line.speakers : [line.speaker];
            const activeQuickSpeaker =
              quickVoiceTarget && quickVoiceTarget.lineId === line.id ? quickVoiceTarget.speaker : null;

            const toggleQuickVoice = (spk) => {
              setQuickVoiceTarget((prev) =>
                prev && prev.lineId === line.id && prev.speaker === spk ? null : { lineId: line.id, speaker: spk }
              );
            };

            const activeQuickVoiceId = activeQuickSpeaker
              ? project.cast?.[activeQuickSpeaker]?.voice || 'Charon'
              : null;
            const activeQuickMeta = activeQuickVoiceId
              ? getVoiceMeta(activeQuickVoiceId, customStudioVoices)
              : null;
            const activeQuickGender = activeQuickMeta?.gender === 'female' ? 'female' : 'male';
            const genderFilteredCustom = customStudioVoices.filter(
              (v) => !v.gender || v.gender === 'neutral' || v.gender === activeQuickGender
            );
            const genderFilteredPrebuilt = PREBUILT_VOICES.filter((v) => v.gender === activeQuickGender);

            return (
              <article
                key={line.id}
                className={`line-card ${line.hasAudio ? 'is-voiced' : ''} ${isPlaying ? 'is-playing' : ''}`}
              >
                <div className="line-top">
                  <div className="line-speaker-row">
                    <span className="line-index">#{String(lIdx + 1).padStart(2, '0')}</span>
                    {!isMulti && (
                      <select
                        className="speaker-select"
                        value={line.speaker}
                        onChange={(e) => onUpdateLine(scene.id, line.id, { speaker: e.target.value })}
                        aria-label="Speaker"
                      >
                        {castNames.map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                        {!castNames.includes(line.speaker) && (
                          <option value={line.speaker}>{line.speaker}</option>
                        )}
                      </select>
                    )}

                    {cardSpeakers.map((spk) => {
                      const spkVoice = project.cast?.[spk]?.voice || 'Charon';
                      const isOpen = activeQuickSpeaker === spk;
                      return (
                        <button
                          key={spk}
                          type="button"
                          className={`chip ${isOpen ? 'active' : ''}`}
                          style={{
                            padding: '4px 9px',
                            fontSize: 12,
                            gap: 4,
                            minHeight: 28,
                          }}
                          title={lang === 'km' ? 'ចុចដើម្បីប្តូរភេទ ឬសំឡេងតួអង្គនេះភ្លាមៗ' : 'Tap to flip Male/Female or swap voice'}
                          onClick={() => toggleQuickVoice(spk)}
                        >
                          <span>
                            {isMulti ? `${spk}: ` : ''}
                            {formatVoiceShortBadge(spkVoice, customStudioVoices)}
                          </span>
                          <ChevronDown size={12} />
                        </button>
                      );
                    })}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {isMulti && (
                      <span className="take-badge" style={{ background: 'var(--sage-soft)', color: 'var(--sage)' }}>
                        {lang === 'km' ? '2 តួអង្គ / 1 Req' : '2 Speakers'}
                      </span>
                    )}
                    {line.durationSec > 0 && (
                      <span className="duration-badge">{line.durationSec.toFixed(1)}s</span>
                    )}
                    {line.takeCount > 0 && <span className="take-badge">Take {line.takeCount}</span>}
                  </div>
                </div>

                {/* Inline 1-Tap Male/Female & Voice Quick-Swap Drawer */}
                {activeQuickSpeaker && onUpdateSpeakerVoice && (
                  <div
                    className="line-expand-area"
                    style={{
                      marginTop: 0,
                      marginBottom: 8,
                      padding: '10px 11px',
                      borderRadius: 10,
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        marginBottom: 8,
                      }}
                    >
                      <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--ink-primary)' }}>
                        {lang === 'km'
                          ? `ប្តូរសំឡេងតួ "${activeQuickSpeaker}"`
                          : `Quick Voice for "${activeQuickSpeaker}"`}
                      </span>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 24, height: 24 }}
                        onClick={() => setQuickVoiceTarget(null)}
                        aria-label="Close voice switcher"
                      >
                        <X size={13} />
                      </button>
                    </div>

                    <div className="chip-row" style={{ marginBottom: 8 }}>
                      <button
                        type="button"
                        className={`chip ${activeQuickGender === 'male' ? 'active' : ''}`}
                        onClick={() => {
                          if (activeQuickGender !== 'male') {
                            onUpdateSpeakerVoice(
                              activeQuickSpeaker,
                              pickVoiceByPreference({ gender: 'male', ageGroup: 'adult' })
                            );
                          }
                        }}
                      >
                        ♂ {lang === 'km' ? 'ប្រុស (Male)' : 'Male'}
                      </button>
                      <button
                        type="button"
                        className={`chip ${activeQuickGender === 'female' ? 'active' : ''}`}
                        onClick={() => {
                          if (activeQuickGender !== 'female') {
                            onUpdateSpeakerVoice(
                              activeQuickSpeaker,
                              pickVoiceByPreference({ gender: 'female', ageGroup: 'adult' })
                            );
                          }
                        }}
                      >
                        ♀ {lang === 'km' ? 'ស្រី (Female)' : 'Female'}
                      </button>
                    </div>

                    <select
                      className="select"
                      style={{ fontSize: 13, padding: '7px 10px' }}
                      value={activeQuickVoiceId || 'Charon'}
                      onChange={(e) => onUpdateSpeakerVoice(activeQuickSpeaker, e.target.value)}
                    >
                      {genderFilteredCustom.length > 0 && (
                        <optgroup label={lang === 'km' ? 'សំឡេងផ្ទាល់ខ្លួន (Kid / Elder)' : 'My Custom Voices'}>
                          {genderFilteredCustom.map((cv) => (
                            <option key={cv.id} value={cv.id}>
                              ★ {cv.gender === 'female' ? '♀' : '♂'} {cv.displayName} ({cv.ageGroup || cv.trait})
                            </option>
                          ))}
                        </optgroup>
                      )}
                      <optgroup
                        label={
                          activeQuickGender === 'female'
                            ? lang === 'km'
                              ? 'សំឡេងស្រី (14)'
                              : 'Female Voices (14)'
                            : lang === 'km'
                              ? 'សំឡេងប្រុស (16)'
                              : 'Male Voices (16)'
                        }
                      >
                        {genderFilteredPrebuilt.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.gender === 'female' ? '♀' : '♂'} {v.id} — {v.ageTag} · {v.trait}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                  </div>
                )}

                <textarea
                  className="textarea textarea-line"
                  rows={isMulti || line.text.length > 350 ? 4 : 2}
                  value={line.text}
                  onChange={(e) => onUpdateLine(scene.id, line.id, { text: e.target.value })}
                  placeholder={lang === 'km' ? 'សរសេរពាក្យត្រូវនិយាយ...' : 'Spoken line...'}
                />

                <div
                  style={{
                    marginTop: 7,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                  }}
                >
                  <button
                    type="button"
                    className="chip"
                    style={{ maxWidth: '100%', overflow: 'hidden' }}
                    onClick={() => setExpandedLineId(isExpanded ? null : line.id)}
                  >
                    <Sliders size={12} />
                    <span
                      style={{
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        maxWidth: 230,
                      }}
                    >
                      {line.style || (lang === 'km' ? 'កែអារម្មណ៍ / សំឡេងសើចដកដង្ហើម' : 'Edit tone & expressions')}
                    </span>
                    {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                  </button>
                </div>

                {isExpanded && (
                  <div className="line-expand-area">
                    <label className="field-label">{t(lang, 'styleLabel')}</label>
                    <input
                      type="text"
                      className="input"
                      value={line.style}
                      onChange={(e) => onUpdateLine(scene.id, line.id, { style: e.target.value })}
                      placeholder="e.g. warm, gentle whisper or excited anime hero"
                    />

                    <div className="chip-row" style={{ marginTop: 8 }}>
                      {STYLE_PRESETS.slice(0, 5).map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          className="chip"
                          style={{ fontSize: 11.5 }}
                          onClick={() => onUpdateLine(scene.id, line.id, { style: preset })}
                        >
                          {preset.split(' ').slice(0, 3).join(' ')}…
                        </button>
                      ))}
                    </div>

                    <div style={{ marginTop: 11 }}>
                      <span className="field-label">{t(lang, 'tagsLabel')}</span>
                      <div className="chip-row">
                        {INLINE_VOCAL_TAGS.map((vt) => (
                          <button
                            key={vt.tag}
                            type="button"
                            className="tag-chip"
                            onClick={() => insertTag(scene.id, line, vt.tag)}
                          >
                            {vt.tag}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                <div className="line-controls-row">
                  <div className="line-audio-actions">
                    {line.hasAudio && (
                      <button
                        type="button"
                        className={`btn btn-sm ${isPlaying ? 'btn-primary' : 'btn-sage'}`}
                        onClick={() => onPlayLine(line.id)}
                      >
                        {isPlaying ? <Square size={13} /> : <Play size={13} />}
                        <span>{isPlaying ? t(lang, 'pause') : t(lang, 'play')}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      className={`btn btn-sm ${line.hasAudio ? 'btn-secondary' : 'btn-primary'}`}
                      disabled={isGenerating || !line.text.trim()}
                      onClick={() => onGenerateLine(scene.id, line)}
                    >
                      {isGenerating ? (
                        <Loader2 size={14} className="spin" />
                      ) : line.hasAudio ? (
                        <RefreshCw size={13} />
                      ) : (
                        <Wand2 size={14} />
                      )}
                      <span>
                        {isGenerating
                          ? t(lang, 'generating')
                          : line.hasAudio
                            ? t(lang, 'reroll')
                            : t(lang, 'generate')}
                      </span>
                    </button>

                    {line.hasAudio && (
                      <button
                        type="button"
                        className="icon-btn ready"
                        title={`Download this line as .${extLabel.toLowerCase()}`}
                        onClick={() => onDownloadLine(sIdx + 1, lIdx + 1, line)}
                      >
                        <Download size={15} />
                      </button>
                    )}
                  </div>

                  <div className="line-edit-actions">
                    <button
                      type="button"
                      className="icon-btn"
                      disabled={lIdx === 0}
                      title="Move up"
                      onClick={() => onMoveLine(scene.id, lIdx, -1)}
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      disabled={lIdx === scene.lines.length - 1}
                      title="Move down"
                      onClick={() => onMoveLine(scene.id, lIdx, 1)}
                    >
                      <ArrowDown size={14} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn btn-danger-ghost"
                      title="Delete line"
                      onClick={() => onDeleteLine(scene.id, line.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ))}

      <button type="button" className="btn btn-secondary btn-block" onClick={onAddScene}>
        <Plus size={16} />
        <span>{t(lang, 'addScene')}</span>
      </button>
    </section>
  );
}
