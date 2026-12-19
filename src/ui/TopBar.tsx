import { ERA_BY_ID, GAME_MODES } from '../game/balance';
import { formatCE, formatRate, getEconomySummary } from '../game/economy';
import { Bar, Icon } from './common';
import { useGame } from './hooks';

export function TopBar({ onOpenMenu, onOpenSettings }: { onOpenMenu: () => void; onOpenSettings: () => void }) {
  const game = useGame();
  const state = game.state;
  if (!state) return null;
  const summary = getEconomySummary(state);
  const load = summary.load;
  const era = ERA_BY_ID[state.era];
  const mode = GAME_MODES[state.mode] ?? GAME_MODES.normal;
  const stability = state.stability;
  const stabilityColor = stability < 35 ? 'var(--danger)' : stability < 65 ? 'var(--warn)' : 'var(--teal)';
  const net = summary.netPerSecond;
  const clock = state.speed >= 4 ? '×4' : `×${state.speed}`;
  const crisisOpen = !state.collapsed && (state.collapseWarned || state.stability < 35);

  return (
    <header className="topbar">
      <div className="topbar-brand">
        <div className="topbar-emblem" aria-hidden="true"><span /></div>
        <div className="topbar-wordmark">
          <strong>HELIOS</strong>
          <span>TIMELINES</span>
        </div>
        <div className="era-chip" title={era.description}>
          <span className="era-chip-kicker">ERA {state.era + 1}/3 · {mode.name.toUpperCase()}</span>
          <span className="era-chip-name" style={{ color: era.color }}>{era.name}</span>
        </div>
      </div>

      <div className="topbar-metrics">
        <div className="metric metric-ce" title="Chronal Energy. Spend it on timelines, upgrades and stabilisation.">
          <span className="metric-label">CHRONAL ENERGY</span>
          <span className="metric-value gold mono">{formatCE(state.ce)} <small>CE</small></span>
          <span className={`metric-sub mono ${net < 0 ? 'negative' : 'positive'}`}>{net >= 0 ? '+' : ''}{formatRate(net)}</span>
        </div>

        <div className="metric metric-stability" title="Global Continuum stability. At 0% a collapse countdown starts.">
          <span className="metric-label">STABILITY</span>
          <span className="metric-value mono" style={{ color: stabilityColor }}>{Math.round(stability)}%</span>
          <div className="metric-bar-row">
            <Bar value={stability} color={stabilityColor} height={4} danger={stability < 30} />
            <span className="metric-tiny mono">TGT {Math.round(summary.stabilityTarget)}%</span>
          </div>
        </div>

        <div className="metric metric-load" title="Continuum Load / Capacity. Above 65% income falls; above 100% is a Breach.">
          <span className="metric-label">LOAD</span>
          <span className="metric-value mono" style={{ color: load.color }}>
            {load.percent}%<small> {load.totalLoad.toFixed(0)}/{load.capacity}</small>
          </span>
          <div className="metric-bar-row">
            <Bar value={load.percent} color={load.color} height={4} danger={load.ratio > 1} />
            <span className="metric-tiny mono" style={{ color: load.color }}>{load.label}</span>
          </div>
        </div>

        <div className="metric metric-branches" title="Active and total timelines. Anomalies click to jump.">
          <span className="metric-label">TIMELINES</span>
          <span className="metric-value mono">{state.branches.length}<small> total</small></span>
          <span className="metric-sub mono">
            {summary.anomalyCount > 0 ? (
              <button className="metric-anomaly-link" onClick={() => game.focusNextAnomaly()} title="Jump to the next anomaly">
                {summary.anomalyCount} anomalies ↗
              </button>
            ) : (
              '0 anomalies'
            )}
          </span>
        </div>

        <div className="metric metric-tree" title="Tree vigor and growth strain. Rooted branches strengthen Prime; fast growth adds strain.">
          <span className="metric-label">TREE</span>
          <span className={`metric-value mono ${summary.tree.status === 'strained' || summary.tree.status === 'overextended' ? 'negative' : 'positive'}`}>
            {Math.round(summary.tree.effectiveStrain)}%<small> strain</small>
          </span>
          <span className="metric-sub mono">{Math.round(summary.tree.rooted * 10) / 10} vigor · {summary.tree.label.toLowerCase()}</span>
        </div>
      </div>

      <div className="topbar-controls">
        <div className="speed-group" role="group" aria-label="Simulation speed">
          <button
            className={`speed-btn ${state.paused ? 'active' : ''}`}
            onClick={() => game.togglePause()}
            title={state.paused ? 'Resume' : 'Pause'}
            aria-label={state.paused ? 'Resume' : 'Pause'}
            disabled={state.collapsed}
          >
            {state.paused ? <Icon name="play" size={14} /> : <Icon name="pause" size={14} />}
          </button>
          {[1, 2, 3, 4].map((sp) => (
            <button
              key={sp}
              className={`speed-btn mono ${!state.paused && state.speed === sp ? 'active' : ''}`}
              onClick={() => game.setSpeed(sp)}
              title={`Speed ×${sp}`}
              disabled={state.collapsed}
            >
              {sp}×
            </button>
          ))}
        </div>
        <div className="topbar-icon-group">
          <button className="icon-btn topbar-btn" onClick={() => game.saveNow()} title="Save now" aria-label="Save"><Icon name="save" size={17} /></button>
          <button className="icon-btn topbar-btn" onClick={onOpenSettings} title="Settings" aria-label="Settings"><Icon name="settings" size={17} /></button>
          <button className="icon-btn topbar-btn" onClick={onOpenMenu} title="Pause menu" aria-label="Pause menu"><Icon name="menu" size={17} /></button>
        </div>
      </div>

      {state.paused && !state.collapsed && !crisisOpen && (
        <div className="paused-ribbon"><Icon name="pause" size={12} /> PAUSED · {clock}</div>
      )}
    </header>
  );
}
