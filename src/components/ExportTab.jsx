import { useState, useEffect } from 'react';
import {
  Download,
  FileArchive,
  Subtitles,
  FileJson,
  Layers,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import { t } from '../data/i18n';

export default function ExportTab({
  lang,
  project,
  settings,
  onUpdateSettings,
  onBuildMasterWav,
  onExportZip,
  onExportSrt,
  onExportProjectJson,
}) {
  const [masterUrl, setMasterUrl] = useState(null);
  const [masterBlob, setMasterBlob] = useState(null);
  const [masterDuration, setMasterDuration] = useState(0);
  const [includeSpeakerSrt, setIncludeSpeakerSrt] = useState(false);
  const [busyAction, setBusyAction] = useState('');

  useEffect(() => {
    return () => {
      if (masterUrl) URL.revokeObjectURL(masterUrl);
    };
  }, [masterUrl]);

  const scenes = project.scenes || [];
  const allLines = scenes.flatMap((s) => s.lines || []);
  const voicedCount = allLines.filter((l) => l.hasAudio).length;

  const handleBuildMaster = async () => {
    setBusyAction('master');
    try {
      const res = await onBuildMasterWav();
      if (res) {
        if (masterUrl) URL.revokeObjectURL(masterUrl);
        const url = URL.createObjectURL(res.blob);
        setMasterBlob(res.blob);
        setMasterUrl(url);
        setMasterDuration(res.durationSec);
      }
    } finally {
      setBusyAction('');
    }
  };

  const handleZip = async () => {
    setBusyAction('zip');
    try {
      await onExportZip({
        stripTags: settings.stripTagsInSrt,
        includeSpeaker: includeSpeakerSrt,
      });
    } finally {
      setBusyAction('');
    }
  };

  return (
    <section aria-label="Export Audio and Subtitles">
      <div className="page-header">
        <h1>{t(lang, 'exportTitle')}</h1>
        <p>{t(lang, 'exportSubtitle')}</p>
      </div>

      {/* Status Summary */}
      <div className={`info-banner ${voicedCount > 0 ? 'sage' : 'amber'}`}>
        <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>
            {voicedCount} / {allLines.length} {t(lang, 'readyLines')}
          </strong>{' '}
          {lang === 'km'
            ? voicedCount === 0
              ? '— សូមចូលផ្ទាំង "ស្ទូឌីយោ" ដើម្បីបង្កើតសំឡេងជាមុនសិន។'
              : '— រួចរាល់សម្រាប់ផ្គុំ និងទាញយកចូល CapCut ឬកម្មវិធីកាត់តវីដេអូ។'
            : voicedCount === 0
              ? '— Go to Studio to generate voices first.'
              : '— Ready to combine and import into CapCut or your video editor.'}
        </div>
      </div>

      {/* Timing & Pause Controls */}
      <div className="panel">
        <div className="two-col">
          <div>
            <label className="field-label">
              {t(lang, 'lineGapLabel')}: <strong>{settings.lineGapMs} ms</strong>
            </label>
            <input
              type="range"
              min={0}
              max={1500}
              step={50}
              style={{ width: '100%', accentColor: 'var(--accent)' }}
              value={settings.lineGapMs}
              onChange={(e) => onUpdateSettings({ lineGapMs: Number(e.target.value) })}
            />
          </div>

          <div>
            <label className="field-label">
              {t(lang, 'sceneGapLabel')}: <strong>{settings.sceneGapMs} ms</strong>
            </label>
            <input
              type="range"
              min={0}
              max={2500}
              step={100}
              style={{ width: '100%', accentColor: 'var(--accent)' }}
              value={settings.sceneGapMs}
              onChange={(e) => onUpdateSettings({ sceneGapMs: Number(e.target.value) })}
            />
          </div>
        </div>
      </div>

      {/* 1. Master Combined WAV */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <Layers size={16} />
            <span>{t(lang, 'masterAudio')}</span>
          </h2>
          {masterDuration > 0 && (
            <span className="duration-badge">{masterDuration.toFixed(1)}s</span>
          )}
        </div>

        <button
          type="button"
          id="build-master-btn"
          className="btn btn-primary btn-block"
          disabled={voicedCount === 0 || busyAction !== ''}
          onClick={handleBuildMaster}
        >
          {busyAction === 'master' ? <Loader2 size={17} className="spin" /> : <Layers size={17} />}
          <span>{t(lang, 'buildMaster')}</span>
        </button>

        {masterUrl && masterBlob && (
          <div style={{ marginTop: 12 }}>
            <audio controls src={masterUrl} className="master-player" />
            <a
              href={masterUrl}
              download={`${(project.title || 'story_master').replace(/\s+/g, '_')}.wav`}
              className="btn btn-sage btn-block"
              style={{ marginTop: 10, textDecoration: 'none' }}
            >
              <Download size={16} />
              <span>{t(lang, 'downloadMaster')}</span>
            </a>
          </div>
        )}
      </div>

      {/* 2. Individual Files ZIP + Subtitles + Project Backup */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <FileArchive size={16} />
            <span>{lang === 'km' ? 'ឯកសារដាច់ៗ និង Subtitle' : 'Individual Clips & Subtitles'}</span>
          </h2>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={settings.stripTagsInSrt}
              onChange={(e) => onUpdateSettings({ stripTagsInSrt: e.target.checked })}
            />
            <span>{t(lang, 'stripTagsSrt')}</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={includeSpeakerSrt}
              onChange={(e) => setIncludeSpeakerSrt(e.target.checked)}
            />
            <span>
              {lang === 'km'
                ? 'បង្ហាញឈ្មោះតួអង្គក្នុង Subtitle (ឧ. Sokha: ...)'
                : 'Include speaker names in SRT captions (e.g. Sokha: ...)'}
            </span>
          </label>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
          <button
            type="button"
            id="export-zip-btn"
            className="btn btn-secondary btn-block"
            disabled={voicedCount === 0 || busyAction !== ''}
            onClick={handleZip}
          >
            {busyAction === 'zip' ? <Loader2 size={16} className="spin" /> : <FileArchive size={16} />}
            <span>{t(lang, 'downloadZip')}</span>
          </button>

          <button
            type="button"
            id="export-srt-btn"
            className="btn btn-secondary btn-block"
            disabled={voicedCount === 0}
            onClick={() =>
              onExportSrt({
                stripTags: settings.stripTagsInSrt,
                includeSpeaker: includeSpeakerSrt,
              })
            }
          >
            <Subtitles size={16} />
            <span>{t(lang, 'downloadSrt')}</span>
          </button>

          <button
            type="button"
            id="export-json-btn"
            className="btn btn-subtle btn-block"
            onClick={onExportProjectJson}
          >
            <FileJson size={16} />
            <span>{t(lang, 'exportJson')}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
