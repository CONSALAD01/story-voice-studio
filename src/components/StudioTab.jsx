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
import { INLINE_VOCAL_TAGS, STYLE_PRESETS, TTS_MODELS, formatVoiceShortBadge } from '../data/voices';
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
            const voiceId = project.cast?.[line.speaker]?.voice || 'Charon';
            const multiVoiceSummary = isMulti
              ? line.speakers
                  .map((spk) => formatVoiceShortBadge(project.cast?.[spk]?.voice || 'Charon', customStudioVoices))
                  .join(' · ')
              : formatVoiceShortBadge(voiceId, customStudioVoices);

            return (
              <article
                key={line.id}
                className={`line-card ${line.hasAudio ? 'is-voiced' : ''} ${isPlaying ? 'is-playing' : ''}`}
              >
                <div className="line-top">
                  <div className="line-speaker-row">
                    <span className="line-index">#{String(lIdx + 1).padStart(2, '0')}</span>
                    {isMulti ? (
                      <span
                        className="speaker-select"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          fontWeight: 700,
                          fontSize: 12.5,
                          padding: '4px 9px',
                        }}
                      >
                        {line.speaker}
                      </span>
                    ) : (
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
                    <span className="voice-mini-tag">{multiVoiceSummary}</span>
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
