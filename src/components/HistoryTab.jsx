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
  Folder,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import { formatBytes } from '../services/wavUtils';
import { formatStorageQuota, formatDriveFolderPath } from '../services/googleDrive';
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

function formatTotalDuration(totalSec) {
  const sec = Math.max(0, Math.round(totalSec || 0));
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s}s`;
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
  const [driveFilter, setDriveFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [expandedFolders, setExpandedFolders] = useState({});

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

  const localProjectFolders = useMemo(() => {
    const map = new Map();
    for (const item of filteredLocal) {
      const key = item.projectId || `title::${item.projectTitle || 'Untitled'}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          projectId: item.projectId || null,
          projectTitle: item.projectTitle || (lang === 'km' ? 'គម្រោងគ្មានឈ្មោះ' : 'Untitled Story'),
          contentMode: item.contentMode || '',
          latestAt: item.createdAt || 0,
          masterCount: 0,
          lineCount: 0,
          totalDurationSec: 0,
          items: [],
        });
      }
      const group = map.get(key);
      group.items.push(item);
      if (item.kind === 'master') group.masterCount += 1;
      else group.lineCount += 1;
      group.totalDurationSec += Number(item.durationSec) || 0;
      if ((item.createdAt || 0) > group.latestAt) {
        group.latestAt = item.createdAt || 0;
      }
    }
    return Array.from(map.values()).sort((a, b) => b.latestAt - a.latestAt);
  }, [filteredLocal, lang]);

  const toggleFolder = (key) => {
    setExpandedFolders((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const groupedDrive = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (driveFiles || []).filter((f) => {
      const kind = f.appProperties?.svsKind || '';
      const isJson = String(f.mimeType || '').includes('json') || /\.json$/i.test(f.name || '');
      const isAudio =
        String(f.mimeType || '').startsWith('audio/') || /\.(mp3|wav)$/i.test(f.name || '');

      if (driveFilter === 'master' && kind !== 'master' && !(isAudio && kind !== 'line')) return false;
      if (driveFilter === 'line' && kind !== 'line') return false;
      if (driveFilter === 'project' && !isJson && kind !== 'project') return false;

      if (!q) return true;
      return (
        String(f.name || '').toLowerCase().includes(q) ||
        String(f.description || '').toLowerCase().includes(q) ||
        String(f.appProperties?.svsProject || '').toLowerCase().includes(q) ||
        String(f.appProperties?.svsCategory || '').toLowerCase().includes(q)
      );
    });

    // Group files by Category / Project folder cleanly
    const map = new Map();
    for (const f of list) {
      const cat = f.appProperties?.svsCategory || 'Story Voice Studio';
      const proj = f.appProperties?.svsProject || (lang === 'km' ? 'ឯកសារទូទៅ' : 'General Files');
      const key = `${cat}::${proj}`;
      if (!map.has(key)) {
        map.set(key, { category: cat, project: proj, files: [] });
      }
      map.get(key).files.push(f);
    }
    return Array.from(map.values());
  }, [driveFiles, driveFilter, query, lang]);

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

          {localProjectFolders.length === 0 ? (
            <div className="empty-state">
              <Clock size={34} color="var(--ink-muted)" />
              <h3>
                {lang === 'km' ? 'មិនទាន់មានប្រវត្តិសំឡេងនៅឡើយទេ' : 'No saved audio history yet'}
              </h3>
              <p>
                {lang === 'km'
                  ? 'រាល់ពេលអ្នកបង្កើតសំឡេង ឬផ្គុំ MP3 រួម វានឹងរៀបចូលជា Folder តាមគម្រោងដោយស្វ័យប្រវត្តិ។'
                  : 'Every line take or combined Master MP3 is automatically grouped into neat Project Folders here.'}
              </p>
            </div>
          ) : (
            localProjectFolders.map((folder, folderIdx) => {
              const isOpen =
                query.trim().length > 0 ||
                (expandedFolders[folder.key] !== undefined
                  ? expandedFolders[folder.key]
                  : folderIdx === 0 && localProjectFolders.length === 1);

              return (
                <div key={folder.key} className="folder-card" data-project-folder={folder.projectTitle}>
                  <div
                    className="folder-head"
                    role="button"
                    tabIndex={0}
                    aria-expanded={isOpen}
                    onClick={() => toggleFolder(folder.key)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleFolder(folder.key);
                      }
                    }}
                  >
                    <div className="folder-head-main">
                      <div className="folder-icon-wrap">
                        <Folder size={18} />
                      </div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="folder-title">{folder.projectTitle}</div>
                        <div className="folder-meta">
                          <span>
                            <strong>{folder.items.length}</strong>{' '}
                            {lang === 'km' ? 'ឯកសារ' : folder.items.length === 1 ? 'file' : 'files'}
                          </span>
                          {folder.masterCount > 0 && (
                            <span style={{ color: 'var(--sage)', fontWeight: 700 }}>
                              · {folder.masterCount} Master
                            </span>
                          )}
                          {folder.lineCount > 0 && (
                            <span>
                              · {folder.lineCount} {lang === 'km' ? 'ឃ្លីប' : 'clips'}
                            </span>
                          )}
                          {folder.totalDurationSec > 0 && (
                            <span>· {formatTotalDuration(folder.totalDurationSec)}</span>
                          )}
                          <span>· {formatRelativeDate(folder.latestAt)}</span>
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                      {folder.projectId && (
                        <button
                          type="button"
                          className="icon-btn"
                          title={lang === 'km' ? 'បើកគម្រោងក្នុង Studio' : 'Open project in Studio'}
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenProject(folder.projectId);
                          }}
                        >
                          <FolderOpen size={15} />
                        </button>
                      )}
                      {isOpen ? (
                        <ChevronDown size={18} color="var(--ink-secondary)" />
                      ) : (
                        <ChevronRight size={18} color="var(--ink-secondary)" />
                      )}
                    </div>
                  </div>

                  {isOpen && (
                    <div className="folder-body">
                      {folder.items.map((item) => {
                        const isPlaying = playingHistoryId === item.id;
                        const isUploading = uploadingHistoryId === item.id;

                        return (
                          <article
                            key={item.id}
                            className={`line-card ${item.kind === 'master' ? 'is-voiced' : ''} ${isPlaying ? 'is-playing' : ''}`}
                            style={{ marginTop: 8, marginBottom: 0 }}
                          >
                            <div className="line-top">
                              <div className="line-speaker-row">
                                <span
                                  className="scene-badge"
                                  style={{
                                    background:
                                      item.kind === 'master' ? 'var(--sage)' : 'var(--ink-primary)',
                                  }}
                                >
                                  {item.kind === 'master'
                                    ? `MASTER ${(item.format || 'MP3').toUpperCase()}`
                                    : item.speaker || 'Line'}
                                </span>
                                {item.voice && (
                                  <span className="voice-mini-tag">{item.voice}</span>
                                )}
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
                                  fontSize: 13,
                                  color: 'var(--ink-secondary)',
                                  marginBottom: 7,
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
                                fontSize: 11.5,
                                color: 'var(--ink-muted)',
                                marginBottom: 8,
                                display: 'flex',
                                gap: 10,
                                flexWrap: 'wrap',
                              }}
                            >
                              <span>{formatRelativeDate(item.createdAt)}</span>
                              {item.driveUploaded && (
                                <span style={{ color: 'var(--sage)', fontWeight: 600 }}>
                                  ✓ Drive:{' '}
                                  {formatDriveFolderPath(
                                    item.contentMode,
                                    item.projectTitle,
                                    item.kind === 'line'
                                  )}
                                </span>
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
                                  title="Back up into its Category / Project folder on your 5 TB Google Drive"
                                >
                                  {isUploading ? (
                                    <Loader2 size={13} className="spin" />
                                  ) : (
                                    <CloudUpload size={13} />
                                  )}
                                  <span>{t(lang, 'saveToDrive')}</span>
                                </button>
                              </div>

                              <button
                                type="button"
                                className="icon-btn btn-danger-ghost"
                                title="Remove from local history"
                                onClick={() => onDeleteHistoryItem(item.id)}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </>
      ) : (
        /* Google Drive 5 TB Cloud History View (Grouped by Category & Project) */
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
                  ? 'App នឹងបង្កើត Folder តាមប្រភេទ (Anime / Short Drama / Education / Language) → តាមឈ្មោះ Project ដោយស្វ័យប្រវត្តិលើ Google Drive របស់អ្នក។'
                  : 'Automatically organizes Master MP3s, individual Lines, SRT subtitles, and project backups into Category / Project folders on your 5 TB Google Drive.'}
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
              <div className="info-banner sage" style={{ alignItems: 'center' }}>
                <Cloud size={18} style={{ flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <strong>{driveSession.user?.emailAddress || t(lang, 'driveConnected')}</strong>
                  {quotaText && <div style={{ fontSize: 12.5 }}>Storage: {quotaText}</div>}
                </div>
                <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                  {driveSession.rootFolderUrl && (
                    <a
                      href={driveSession.rootFolderUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-sm btn-secondary"
                      style={{ textDecoration: 'none' }}
                      title="Open Story Voice Studio folder in Google Drive"
                    >
                      <ExternalLink size={13} />
                      <span>Drive</span>
                    </a>
                  )}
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
              </div>

              {/* Drive Filter Chips */}
              <div className="chip-row" style={{ marginBottom: 14 }}>
                {[
                  { id: 'all', label: t(lang, 'filterAll') },
                  { id: 'master', label: t(lang, 'filterMasters') },
                  { id: 'line', label: t(lang, 'filterLines') },
                  { id: 'project', label: lang === 'km' ? 'គម្រោង (.json)' : 'Projects (.json)' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className={`chip ${driveFilter === f.id ? 'active' : ''}`}
                    onClick={() => setDriveFilter(f.id)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {groupedDrive.length === 0 ? (
                <div className="panel" style={{ textAlign: 'center', color: 'var(--ink-secondary)' }}>
                  {lang === 'km'
                    ? 'មិនទាន់មានឯកសារក្នុង Folder "Story Voice Studio" លើ Drive នៅឡើយទេ។'
                    : 'No files in your "Story Voice Studio" Drive folders yet. Save any MP3 or episode to Drive!'}
                </div>
              ) : (
                groupedDrive.map((group) => (
                  <div key={`${group.category}::${group.project}`} className="scene-block">
                    <div className="scene-header" style={{ marginBottom: 8 }}>
                      <div className="scene-title-group" style={{ flex: 1 }}>
                        <span className="scene-badge" style={{ background: 'var(--accent)' }}>
                          {group.category}
                        </span>
                        <Folder size={15} color="var(--ink-secondary)" style={{ flexShrink: 0 }} />
                        <span className="scene-name">{group.project}</span>
                      </div>
                      <span className="take-badge">{group.files.length} files</span>
                    </div>

                    {group.files.map((f) => {
                      const kind = f.appProperties?.svsKind || '';
                      const isAudio =
                        String(f.mimeType || '').startsWith('audio/') ||
                        /\.(mp3|wav)$/i.test(f.name || '');
                      const isJson =
                        String(f.mimeType || '').includes('json') || /\.json$/i.test(f.name || '');
                      const isPlaying = playingHistoryId === `drive::${f.id}`;

                      const badgeLabel =
                        kind === 'master'
                          ? 'MASTER'
                          : kind === 'line'
                            ? 'LINE'
                            : isJson
                              ? 'PROJECT'
                              : isAudio
                                ? 'AUDIO'
                                : 'SRT';

                      return (
                        <article key={f.id} className="line-card">
                          <div className="line-top">
                            <div className="line-speaker-row" style={{ minWidth: 0 }}>
                              <span
                                className="scene-badge"
                                style={{
                                  background:
                                    kind === 'master' || (isAudio && kind !== 'line')
                                      ? 'var(--sage)'
                                      : isJson
                                        ? 'var(--accent)'
                                        : 'var(--ink-primary)',
                                }}
                              >
                                {badgeLabel}
                              </span>
                              <strong
                                style={{
                                  fontSize: 13.5,
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                  maxWidth: 210,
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
                    })}
                  </div>
                ))
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
