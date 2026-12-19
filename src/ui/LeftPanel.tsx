import { Icon, type IconName } from './common';
import { useGame } from './hooks';
import { CreatePanel } from './panels/CreatePanel';
import { OverviewPanel } from './panels/OverviewPanel';

export type LeftTab = 'create' | 'overview';

const TABS: Array<{ id: LeftTab; label: string; icon: IconName }> = [
  { id: 'create', label: 'CREATE', icon: 'plus' },
  { id: 'overview', label: 'OVERVIEW', icon: 'grid' },
];

export function LeftPanel({
  tab,
  onTabChange,
  onCollapse,
}: {
  tab: LeftTab;
  onTabChange: (tab: LeftTab) => void;
  onCollapse: () => void;
}) {
  const game = useGame();
  const state = game.state;
  if (!state) return null;

  return (
    <aside className="side-panel left-panel">
      <header className="side-head">
        <div>
          <div className="kicker">CONTROL</div>
          <div className="side-title">DIRECTORATE CONSOLE</div>
        </div>
        <button className="icon-btn sm" onClick={onCollapse} title="Collapse panel" aria-label="Collapse panel">
          <Icon name="chevronLeft" size={16} />
        </button>
      </header>

      <nav className="left-tabs two" aria-label="Management sections">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={`left-tab ${tab === t.id ? 'active' : ''}`}
            onClick={() => {
              if (tab !== t.id) game.audio.uiTab();
              onTabChange(t.id);
            }}
            title={t.label}
          >
            <Icon name={t.icon} size={16} />
            <span>{t.label}</span>
          </button>
        ))}
      </nav>

      <div className="side-content">
        {tab === 'create' && <CreatePanel />}
        {tab === 'overview' && <OverviewPanel />}
      </div>
    </aside>
  );
}
