import { FileText, Sliders, Users, Clock, Download } from 'lucide-react';
import { t } from '../data/i18n';

export default function BottomNav({
  activeTab,
  onChangeTab,
  lang,
  lineCount,
  voicedCount,
  castCount,
  historyCount,
}) {
  const tabs = [
    { id: 'import', label: t(lang, 'navImport'), icon: FileText, badge: null },
    {
      id: 'studio',
      label: t(lang, 'navStudio'),
      icon: Sliders,
      badge: lineCount > 0 ? `${voicedCount}/${lineCount}` : null,
    },
    { id: 'cast', label: t(lang, 'navCast'), icon: Users, badge: castCount > 0 ? String(castCount) : null },
    {
      id: 'history',
      label: t(lang, 'navHistory'),
      icon: Clock,
      badge: historyCount > 0 ? String(historyCount > 99 ? '99+' : historyCount) : null,
    },
    { id: 'export', label: t(lang, 'navExport'), icon: Download, badge: null },
  ];

  return (
    <nav className="bottom-nav" aria-label="Primary navigation">
      <div className="bottom-nav-inner">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              id={`nav-tab-${tab.id}`}
              className={`nav-item ${isActive ? 'active' : ''}`}
              onClick={() => onChangeTab(tab.id)}
            >
              <Icon size={19} strokeWidth={isActive ? 2.3 : 1.9} />
              <span>{tab.label}</span>
              {tab.badge && <span className="nav-badge">{tab.badge}</span>}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
