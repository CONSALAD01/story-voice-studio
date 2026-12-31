import { useState, useMemo } from 'react';
import {
  Play,
  Square,
  Download,
  Trash2,
  Cloud,
  CloudUpload,
  RefreshCw,
  Search,
  Clock,
  FolderOpen,
  HardDrive,
  Loader2,
  ExternalLink,
} from 'lucide-react';
import { formatBytes } from '../services/wavUtils';
import { formatStorageQuota } from '../services/googleDrive';
import { t } from '../data/i18n';

function formatRelativeDate(ts) {
  try {
    const d = new Date(ts);
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export default function HistoryTab({
  lang,
  historyItems,
  playingHistoryId,
  driveSession,
  driveFiles,
  loadingDrive,
  uploadingHistoryId,
  hasDriveClientId,
  onPlayHistoryItem,
  onDownloadHistoryItem,
  onUploadHistoryToDrive,
  onDeleteHistoryItem,
  onClearHistory,
  onOpenProject,
  onConnectDrive,
  onRefreshDrive,
  onPlayDriveFile,
  onDownloadDriveFile,
  onRestoreDriveProject,
  onDeleteDriveFile,
  onOpenSettings,
}) {
  const [sourceTab, setSourceTab] = useState('local');
  const [filterType, setFilterType] = useState('all');
  const [query, setQuery] = useState('');

  const filteredLocal = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (historyItems || []).filter((item) => {
      if (filterType === 'master' && item.kind !== 'master') return false;
      if (filterType === 'line' && item.kind !== 'line') return false;
      if (!q) return true;
      return (
        String(item.projectTitle || '').toLowerCase().includes(q) ||
        String(item.speaker || '').toLowerCase().includes(q) ||
        String(item.text || '').toLowerCase().includes(q)
      );
    });
  }, [historyItems, filterType, query]);

  const filteredDrive = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (driveFiles || []).filter((f) => {
      if (!q) return true;
      return (
        String(f.name || '').toLowerCase().includes(q) ||
        String(f.description || '').toLowerCase().includes(q)
      );
    });
  }, [driveFiles, query]);

  const quotaText = formatStorageQuota(driveSession?.storageQuota);

  return (
    <section aria-label="Generation History">
      <div className="page-header">
        <h1>{t(lang, 'historyTitle')}</h1>
        <p>{t(lang, 'historySubtitle')}</p>
      </div>

      {/* Local vs Google Drive Switcher */}
      <div className="segmented-tabs" style={{ marginBottom: 14 }}>
        <button
          type="button"
          id="history-tab-local"
          className={`segmented-btn ${sourceTab === 'local' ? 'active' : ''}`}
          onClick={() => setSourceTab('local')}
        >
          <HardDrive size={15} />
          <span>
            {t(lang, 'localHistoryTab')} ({historyItems.length})
          </span>
        </button>
        <button
          type="button"
          id="history-tab-drive"
          className={`segmented-btn ${sourceTab === 'drive' ? 'active' : ''}`}
          onClick={() => setSourceTab('drive')}
        >
          <Cloud size={15} />
          <span>
            {t(lang, 'driveHistoryTab')} {driveSession ? `(${driveFiles.length})` : ''}
          </span>
        </button>
      </div>

      {/* Search Box */}
      <div className="panel" style={{ padding: '10px 12px', marginBottom: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Search size={16} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
          <input
            type="text"
            style={{ border: 'none', background: 'transparent', width: '100%', outline: 'none' }}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(lang, 'searchHistoryPlaceholder')}
          />
        </div>
      </div>

      {sourceTab === 'local' ? (
        <>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              marginBottom: 12,
              flexWrap: 'wrap',
            }}
          >
            <div className="chip-row">
              {[
                { id: 'all', label: t(lang, 'filterAll') },
                { id: 'master', label: t(lang, 'filterMasters') },
                { id: 'line', label: t(lang, 'filterLines') },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`chip ${filterType === f.id ? 'active' : ''}`}
                  onClick={() => setFilterType(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {historyItems.length > 0 && (
              <button
                type="button"
                className="btn btn-sm btn-danger-ghost"
                onClick={onClearHistory}
              >
                <Trash2 size={13} />
                <span>{lang === 'km' ? 'សម្អាតទាំងអស់' : 'Clear All'}</span>
              </button>
            )}
          </div>

          {filteredLocal.length === 0 ? (
            <div className="empty-state">
              <Clock size={34} color="var(--ink-muted)" />
              <h3>
                {lang === 'km' ? 'មិនទាន់មានប្រវត្តិសំឡេងនៅឡើយទេ' : 'No saved audio history yet'}
              </h3>
              <p>
                {lang === 'km'
                  ? 'រាល់ពេលអ្នកបង្កើតសំឡេង ឬផ្គុំ MP3 រួម វានឹងរក្សាទុកក្នុងប្រវត្តិនេះដោយស្វ័យប្រវត្តិ។'
                  : 'Every line take or combined Master MP3 you create is automatically logged here so you can replay or re-download anytime.'}
              </p>
            </div>
          ) : (
            filteredLocal.map((item) => {
              const isPlaying = playingHistoryId === item.id;
              const isUploading = uploadingHistoryId === item.id;

              return (
                <article
                  key={item.id}
                  className={`line-card ${item.kind === 'master' ? 'is-voiced' : ''} ${isPlaying ? 'is-playing' : ''}`}
                >
                  <div className="line-top">
                    <div className="line-speaker-row">
                      <span
                        className="scene-badge"
                        style={{
                          background: item.kind === 'master' ? 'var(--sage)' : 'var(--ink-primary)',
                        }}
                      >
                        {item.kind === 'master'
                          ? `MASTER ${(item.format || 'MP3').toUpperCase()}`
                          : item.speaker || 'Line'}
                      </span>
                      <strong style={{ fontSize: 14 }}>{item.projectTitle}</strong>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      {item.durationSec > 0 && (
                        <span className="duration-badge">{item.durationSec.toFixed(1)}s</span>
                      )}
                      {item.sizeBytes > 0 && (
                        <span className="take-badge">{formatBytes(item.sizeBytes)}</span>
                      )}
                    </div>
                  </div>

                  {item.text && (
                    <div
                      style={{
                        fontSize: 13.5,
                        color: 'var(--ink-secondary)',
                        marginBottom: 8,
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                      }}
                    >
                      {item.text}
                    </div>
                  )}

                  <div
                    style={{
                      fontSize: 12,
                      color: 'var(--ink-muted)',
                      marginBottom: 9,
                      display: 'flex',
                      gap: 10,
                      flexWrap: 'wrap',
                    }}
                  >
                    <span>{formatRelativeDate(item.createdAt)}</span>
                    {item.voice && <span>Voice: {item.voice}</span>}
                    {item.driveUploaded && (
                      <span style={{ color: 'var(--sage)', fontWeight: 600 }}>✓ On Google Drive</span>
                    )}
                  </div>

                  <div className="line-controls-row" style={{ marginTop: 0 }}>
                    <div className="line-audio-actions">
                      <button
                        type="button"
                        className={`btn btn-sm ${isPlaying ? 'btn-primary' : 'btn-sage'}`}
                        onClick={() => onPlayHistoryItem(item)}
                      >
                        {isPlaying ? <Square size={13} /> : <Play size={13} />}
                        <span>{isPlaying ? t(lang, 'pause') : t(lang, 'play')}</span>
                      </button>

                      <button
                        type="button"
                        className="btn btn-sm btn-secondary"
                        onClick={() => onDownloadHistoryItem(item)}
                      >
                        <Download size={13} />
                        <span>.{(item.format || 'mp3').toLowerCase()}</span>
                      </button>

                      <button
                        type="button"
                        className="btn btn-sm btn-subtle"
                        disabled={isUploading}
                        onClick={() => onUploadHistoryToDrive(item)}
                        title="Back up this audio to your 5 TB Google Drive"
                      >
                        {isUploading ? <Loader2 size={13} className="spin" /> : <CloudUpload size={13} />}
                        <span>{t(lang, 'saveToDrive')}</span>
                      </button>
                    </div>

                    <div className="line-edit-actions">
                      {item.projectId && (
                        <button
                          type="button"
                          className="icon-btn"
                          title="Open project in Studio"
                          onClick={() => onOpenProject(item.projectId)}
                        >
                          <FolderOpen size={14} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="icon-btn btn-danger-ghost"
                        title="Remove from local history"
                        onClick={() => onDeleteHistoryItem(item.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </>
      ) : (
        /* Google Drive 5 TB Cloud History View */
        <div>
          {!driveSession ? (
            <div className="empty-state">
              <Cloud size={38} color="var(--accent)" />
              <h3>
                {lang === 'km'
                  ? 'ភ្ជាប់ Google Drive 5 TB របស់អ្នក'
                  : 'Connect Your 5 TB Google Drive'}
              </h3>
              <p>
                {lang === 'km'
                  ? 'រក្សាទុកឯកសារ MP3, Subtitle (.srt) និងគម្រោងទាំងអស់ទៅក្នុង Folder "Story Voice Studio" លើ Google Drive របស់អ្នក ដើម្បីចូលមើលពីទូរស័ព្ទណាក៏បាន។'
                  : 'Back up Master MP3s, SRT subtitles, and project backups into a dedicated "Story Voice Studio" folder on your own Google Drive.'}
              </p>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
                {hasDriveClientId ? (
                  <button
                    type="button"
                    id="connect-drive-btn"
                    className="btn btn-primary"
                    onClick={onConnectDrive}
                  >
                    <Cloud size={16} />
                    <span>{t(lang, 'connectDrive')}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    id="setup-drive-settings-btn"
                    className="btn btn-primary"
                    onClick={onOpenSettings}
                  >
                    <Cloud size={16} />
                    <span>
                      {lang === 'km' ? 'រៀបចំ Google Drive ក្នុង Settings' : 'Set Up Google Drive in Settings'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="info-banner sage">
                <Cloud size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                <div style={{ flex: 1 }}>
                  <strong>{driveSession.user?.emailAddress || t(lang, 'driveConnected')}</strong>
                  {quotaText && <div style={{ fontSize: 12.5 }}>Storage: {quotaText}</div>}
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-secondary"
                  disabled={loadingDrive}
                  onClick={onRefreshDrive}
                >
                  {loadingDrive ? <Loader2 size={13} className="spin" /> : <RefreshCw size={13} />}
                  <span>{t(lang, 'refreshDrive')}</span>
                </button>
              </div>

              {filteredDrive.length === 0 ? (
                <div className="panel" style={{ textAlign: 'center', color: 'var(--ink-secondary)' }}>
                  {lang === 'km'
                    ? 'មិនទាន់មានឯកសារក្នុង Folder "Story Voice Studio" លើ Drive នៅឡើយទេ។'
                    : 'No files in your "Story Voice Studio" Drive folder yet. Save any MP3 or episode to Drive!'}
                </div>
              ) : (
                filteredDrive.map((f) => {
                  const isAudio =
                    String(f.mimeType || '').startsWith('audio/') ||
                    /\.(mp3|wav)$/i.test(f.name || '');
                  const isJson =
                    String(f.mimeType || '').includes('json') || /\.json$/i.test(f.name || '');
                  const isPlaying = playingHistoryId === `drive::${f.id}`;

                  return (
                    <article key={f.id} className="line-card">
                      <div className="line-top">
                        <div className="line-speaker-row" style={{ minWidth: 0 }}>
                          <span
                            className="scene-badge"
                            style={{
                              background: isAudio
                                ? 'var(--sage)'
                                : isJson
                                  ? 'var(--accent)'
                                  : 'var(--ink-secondary)',
                            }}
                          >
                            {isAudio ? 'AUDIO' : isJson ? 'PROJECT' : 'FILE'}
                          </span>
                          <strong
                            style={{
                              fontSize: 13.5,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              maxWidth: 220,
                            }}
                          >
                            {f.name}
                          </strong>
                        </div>
                        {f.size && <span className="take-badge">{formatBytes(Number(f.size))}</span>}
                      </div>

                      <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginBottom: 9 }}>
                        {formatRelativeDate(f.createdTime)}
                        {f.description ? ` · ${f.description}` : ''}
                      </div>

                      <div className="line-controls-row" style={{ marginTop: 0 }}>
                        <div className="line-audio-actions">
                          {isAudio && (
                            <button
                              type="button"
                              className={`btn btn-sm ${isPlaying ? 'btn-primary' : 'btn-sage'}`}
                              onClick={() => onPlayDriveFile(f)}
                            >
                              {isPlaying ? <Square size={13} /> : <Play size={13} />}
                              <span>{isPlaying ? t(lang, 'pause') : t(lang, 'play')}</span>
                            </button>
                          )}

                          {isJson && (
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              onClick={() => onRestoreDriveProject(f)}
                            >
                              <FolderOpen size={13} />
                              <span>{t(lang, 'restoreProject')}</span>
                            </button>
                          )}

                          <button
                            type="button"
                            className="btn btn-sm btn-secondary"
                            onClick={() => onDownloadDriveFile(f)}
                          >
                            <Download size={13} />
                            <span>{lang === 'km' ? 'ទាញយក' : 'Download'}</span>
                          </button>

                          {f.webViewLink && (
                            <a
                              href={f.webViewLink}
                              target="_blank"
                              rel="noreferrer"
                              className="icon-btn"
                              title="Open in Google Drive"
                            >
                              <ExternalLink size={14} />
                            </a>
                          )}
                        </div>

                        <button
                          type="button"
                          className="icon-btn btn-danger-ghost"
                          title="Delete from Google Drive"
                          onClick={() => onDeleteDriveFile(f)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </article>
                  );
                })
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
