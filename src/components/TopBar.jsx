import { ChevronDown, KeyRound } from 'lucide-react';
import { t } from '../data/i18n';

export default function TopBar({
  lang,
  onToggleLang,
  projectTitle,
  hasApiKey,
  onOpenProjects,
  onOpenSettings,
}) {
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div className="brand-group">
          <img src="./icons/icon-192.png" alt="Story Voice Studio" className="brand-logo" />
          <button
            type="button"
            id="project-switcher-btn"
            className="project-pill"
            onClick={onOpenProjects}
            title="Switch or create project"
          >
            <span className="project-pill-text">{projectTitle}</span>
            <ChevronDown size={15} />
          </button>
        </div>

        <div className="topbar-actions">
          <button
            type="button"
            id="lang-toggle-btn"
            className="lang-toggle"
            onClick={onToggleLang}
            aria-label="Toggle UI language"
          >
            {lang === 'km' ? 'EN' : 'ខ្មែរ'}
          </button>

          <button
            type="button"
            id="api-key-btn"
            className={`key-pill ${hasApiKey ? 'ready' : 'needed'}`}
            onClick={onOpenSettings}
          >
            <span className="status-dot" />
            <KeyRound size={13} />
            <span>{hasApiKey ? t(lang, 'apiKeyReady') : t(lang, 'apiKeyNeeded')}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
