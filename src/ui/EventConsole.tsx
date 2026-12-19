import { useState } from 'react';
import { Icon } from './common';
import { useGame } from './hooks';

const KIND_COLOR: Record<string, string> = {
  system: '#8ea3c4',
  economy: '#5ce1e6',
  warning: '#ffb347',
  danger: '#ff6b6b',
  success: '#43e0c0',
  event: '#f6c453',
};

function clock(t: number): string {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function EventConsole({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const game = useGame();
  const state = game.state;
  const [showAll, setShowAll] = useState(false);
  if (!state) return null;
  const reversed = [...state.history].reverse();
  const latest = reversed[0];
  const entries = showAll ? reversed : reversed.slice(0, 3);

  return (
    <section className={`event-console ${collapsed ? 'collapsed' : ''}`}>
      <header className="console-head">
        <button className="console-toggle" onClick={onToggle} title={collapsed ? 'Expand log' : 'Collapse log'}>
          <Icon name={collapsed ? 'chevronRight' : 'chevronLeft'} size={13} />
          <span className="console-title">EVENT LOG</span>
          <span className="console-count mono">{state.history.length}</span>
        </button>
        {collapsed && latest && (
          <span className="console-latest" style={{ color: KIND_COLOR[latest.kind] ?? '#8ea3c4' }}>{latest.text}</span>
        )}
        {!collapsed && (
          <button className="console-filter" onClick={() => setShowAll((v) => !v)}>
            {showAll ? 'LATEST 3' : 'SHOW ALL'}
          </button>
        )}
      </header>
      {!collapsed && (
        <div className="console-body">
          {entries.map((entry) => (
            <div key={entry.id} className={`console-row kind-${entry.kind}`}>
              <span className="console-time mono">{clock(entry.t)}</span>
              <span className="console-text">{entry.text}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
