import { BALANCE, BRANCH_TYPES, GAME_MODES } from '../../game/balance';
import { formatCE, formatRate, getEconomySummary } from '../../game/economy';
import { getBranchColor } from '../../render/TimelineRenderer';
import { Bar, Icon, Pill } from '../common';
import { useGame } from '../hooks';

export function OverviewPanel() {
  const game = useGame();
  const state = game.state;
  if (!state) return null;
  const summary = getEconomySummary(state);
  const mode = GAME_MODES[state.mode] ?? GAME_MODES.normal;
  const statsById = new Map(summary.branchStats.map((s) => [s.id, s]));
  const load = summary.load;
  const tree = summary.tree;
  const strainColor =
    tree.status === 'overextended' ? 'var(--danger)' : tree.status === 'strained' ? 'var(--warn)' : tree.status === 'growing' ? 'var(--gold)' : 'var(--teal)';
  const rows = [...state.branches].sort((a, b) => {
    const sev = b.anomalySeverity - a.anomalySeverity;
    if (sev !== 0) return sev;
    return a.stability - b.stability;
  });

  return (
    <div className="panel-scroll">
      <div className="panel-intro">
        <div className="panel-intro-title">CONTINUUM OVERVIEW</div>
        <p>Your network at a glance. Click a timeline to inspect it and move the camera.</p>
        <div className="overview-jump-row">
          <button
            className="btn btn-secondary btn-xs"
            disabled={summary.anomalyCount === 0}
            onClick={() => game.focusNextAnomaly()}
            title="Move to the next anomaly"
          >
            <Icon name="warning" size={13} /> Next anomaly{summary.anomalyCount > 0 ? ` (${summary.anomalyCount})` : ''}
          </button>
        </div>
      </div>

      <div className="overview-grid">
        <div className="stat-card">
          <span>NET INCOME</span>
          <strong className="gold">{formatRate(summary.netPerSecond)}</strong>
          <small>Prime {formatRate(summary.primeIncome)} · Branches {formatRate(summary.branchNet)}</small>
        </div>
        <div className="stat-card">
          <span>CONTINUUM LOAD</span>
          <strong style={{ color: load.color }}>{load.percent}%</strong>
          <small>{load.totalLoad.toFixed(1)} / {load.capacity} · {load.label}</small>
        </div>
        <div className="stat-card">
          <span>STABILITY</span>
          <strong style={{ color: state.stability < 40 ? 'var(--danger)' : state.stability < 70 ? 'var(--warn)' : 'var(--teal)' }}>
            {Math.round(state.stability)}%
          </strong>
          <small>Target {Math.round(summary.stabilityTarget)}%</small>
        </div>
        <div className="stat-card">
          <span>ANOMALIES</span>
          <strong style={{ color: summary.anomalyCount > 0 ? 'var(--danger)' : 'var(--teal)' }}>{summary.anomalyCount}</strong>
          <small>Lifetime CE {formatCE(state.lifetimeCE)}</small>
        </div>
      </div>

      <div className={`tree-card tree-${tree.status}`}>
        <div className="kicker">CONTINUUM TREE · <span style={{ color: strainColor }}>{tree.label}</span></div>
        <div className="tree-grid">
          <div>
            <span>VIGOR</span>
            <strong className="mono">{tree.rooted.toFixed(1)}</strong>
            <small>{tree.mature} rooted · {tree.young} young</small>
          </div>
          <div>
            <span>GROWTH STRAIN</span>
            <strong className="mono" style={{ color: strainColor }}>{Math.round(tree.effectiveStrain)}%</strong>
            <small>{tree.strainMitigation > 0.005 ? `Tree absorbs ${Math.round(tree.strainMitigation * 100)}% · ` : ''}fades {BALANCE.growthStrainDecayPerSecond}/s</small>
          </div>
        </div>
        <Bar value={tree.effectiveStrain} color={strainColor} height={5} danger={tree.status === 'overextended'} />
        <div className="tree-effects">
          <span>Prime income ×{tree.primeIncomeMult.toFixed(2)}</span>
          <span>Stability target {tree.vigorStabilityBonus - tree.stabilityPenalty >= 0 ? '+' : ''}{(tree.vigorStabilityBonus - tree.stabilityPenalty).toFixed(1)}</span>
          <span>Anomaly risk ×{tree.anomalyRiskMult.toFixed(2)}</span>
        </div>
        {tree.status === 'strained' || tree.status === 'overextended' ? (
          <p className="tree-warning">Growing too fast: young timelines lose stability and anomaly risk rises. Wait for strain to fade, or terminate a timeline.</p>
        ) : (
          <p className="tree-note">Branches root after {BALANCE.treeRootingSeconds}s and strengthen Prime. Each new branch adds {(BALANCE.growthStrainPerBranch * mode.strainMult).toFixed(1)} strain on {mode.name} mode.</p>
        )}
      </div>

      <div className="section-label">ALL TIMELINES ({state.branches.length})</div>
      {rows.length === 0 ? (
        <div className="empty-note">
          <Icon name="layers" size={18} />
          <span>Only the Prime Continuum exists. Open CREATE to make your first divergence.</span>
        </div>
      ) : (
        <div className="overview-list">
          {rows.map((b) => {
            const stats = statsById.get(b.id)!;
            const type = BRANCH_TYPES[b.typeId];
            const color = getBranchColor(b, stats);
            const selected = game.selection?.kind === 'branch' && game.selection.id === b.id;
            return (
              <button
                key={b.id}
                className={`overview-row ${selected ? 'selected' : ''}`}
                onClick={() => game.focusBranch(b.id)}
                style={{ ['--row-color' as string]: color }}
              >
                <div className="overview-row-top">
                  <span className="color-dot" style={{ background: color }} />
                  <span className="overview-name">{b.name}</span>
                  <span className="overview-net mono">{formatRate(stats.netIncome)}</span>
                </div>
                <div className="overview-row-tags">
                  <span>{type.short}</span>
                  <span className="mono">AGE {Math.floor(stats.age)}s</span>
                  <span className="mono">LOAD {stats.load.toFixed(1)}</span>
                  {b.contained && <Pill color="var(--muted)" className="tiny-pill">ISOLATED</Pill>}
                  {b.anomalySeverity > 0 && <Pill color={b.anomalySeverity >= 2 ? 'var(--danger)' : 'var(--warn)'} className="tiny-pill">ANOMALY {b.anomalySeverity}</Pill>}
                  {stats.boosted && <Pill color="var(--gold)" className="tiny-pill">BOOSTED</Pill>}
                </div>
                <div className="overview-bars">
                  <Bar value={stats.stability} color={color} height={4} danger={stats.stability < 30} />
                  <span className="mono">{Math.round(stats.stability)}%</span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      <div className="overview-footnote">
        <Icon name="info" size={13} /> {mode.name} mode · Load efficiency ×{load.efficiency.toFixed(2)} · {summary.activeBranches} active, {state.branches.length - summary.activeBranches} isolated.
      </div>
    </div>
  );
}
