import { X, Plus, Trash2, Check } from 'lucide-react';
import { t } from '../data/i18n';

export default function ProjectsModal({
  lang,
  projects,
  activeProjectId,
  onSelectProject,
  onCreateProject,
  onDeleteProject,
  onRenameProject,
  onClose,
}) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="projects-title" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2 id="projects-title">{t(lang, 'projectsTitle')}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <button
          type="button"
          className="btn btn-primary btn-block"
          style={{ marginBottom: 14 }}
          onClick={() => {
            onCreateProject();
            onClose();
          }}
        >
          <Plus size={16} />
          <span>{t(lang, 'newProject')}</span>
        </button>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {projects.map((p) => {
            const isActive = p.id === activeProjectId;
            const totalLines = (p.scenes || []).reduce((acc, s) => acc + (s.lines?.length || 0), 0);
            const voiced = (p.scenes || []).reduce(
              (acc, s) => acc + (s.lines || []).filter((l) => l.hasAudio).length,
              0
            );

            return (
              <div
                key={p.id}
                style={{
                  padding: '11px 12px',
                  borderRadius: 12,
                  border: isActive ? '1.5px solid var(--accent)' : '1px solid var(--border-hairline)',
                  background: isActive ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  {isActive ? (
                    <input
                      type="text"
                      className="input"
                      style={{ padding: '5px 8px', fontSize: 14, fontWeight: 700, background: '#fff' }}
                      value={p.title}
                      onChange={(e) => onRenameProject(p.id, e.target.value)}
                    />
                  ) : (
                    <button
                      type="button"
                      style={{
                        textAlign: 'left',
                        width: '100%',
                        fontWeight: 700,
                        fontSize: 14.5,
                        color: 'var(--ink-primary)',
                      }}
                      onClick={() => {
                        onSelectProject(p.id);
                        onClose();
                      }}
                    >
                      {p.title}
                    </button>
                  )}
                  <div style={{ fontSize: 12, color: 'var(--ink-secondary)', marginTop: 3 }}>
                    {p.scenes?.length || 0} {t(lang, 'scenes')} · {voiced}/{totalLines} {t(lang, 'readyLines')}
                  </div>
                </div>

                {isActive && <Check size={17} color="var(--accent)" />}

                {projects.length > 1 && (
                  <button
                    type="button"
                    className="icon-btn btn-danger-ghost"
                    title="Delete project"
                    onClick={() => onDeleteProject(p.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
