import { BALANCE, BRANCH_TYPES, GAME_MODES, UPGRADES } from '../game/balance';
import { formatRate, getBranchStats, getEconomySummary, getUpgradeCost } from '../game/economy';
import {
  getContainmentBlockReason,
  getOutcomeBlockReason,
  getStabiliseBlockReason,
  getStabiliseCost,
  getStabiliseHeat,
  getStabiliseRestore,
  getTerminateSalvage,
  getTerminationBoostTargets,
  getUpgradeBlockReason,
} from '../game/engine';
import { EVENT_BY_ID } from '../game/history';
import type { Branch } from '../game/types';
import { getBranchColor } from '../render/TimelineRenderer';
import { Bar, Icon, Pill } from './common';
import { useGame } from './hooks';

export function Inspector({
  onCollapse,
  onRequestTerminate,
  onOpenOverview,
}: {
  onCollapse: () => void;
  onRequestTerminate: (branchId: string) => void;
  onOpenOverview: () => void;
}) {
  const game = useGame();
  const state = game.state;
  if (!state) return null;
  const selection = game.selection;
  const branch = selection?.kind === 'branch' ? state.branches.find((b) => b.id === selection.id) ?? null : null;

  let title = 'STANDBY';
  if (branch) title = 'TIMELINE';
  else if (selection?.kind === 'event') title = 'MILESTONE';
  else if (selection?.kind === 'prime') title = 'PRIME CONTINUUM';

  return (
    <aside className="side-panel right-panel">
      <header className="side-head">
        <div>
          <div className="kicker">INSPECTOR</div>
          <div className="side-title">{title}</div>
        </div>
        <button className="icon-btn sm" onClick={onCollapse} title="Collapse inspector" aria-label="Collapse inspector">
          <Icon name="chevronRight" size={16} />
        </button>
      </header>
      <div className="side-content inspector-content">
        {branch ? (
          <BranchInspector branch={branch} onRequestTerminate={onRequestTerminate} />
        ) : selection?.kind === 'event' ? (
          <EventInspector eventId={selection.id} />
        ) : selection?.kind === 'prime' ? (
          <PrimeInspector onOpenOverview={onOpenOverview} />
        ) : (
          <div className="panel-scroll">
            <div className="inspector-empty">
              <div className="inspector-empty-icon"><Icon name="target" size={28} /></div>
              <h3>SELECT A TIMELINE</h3>
              <p>Click a branch, a milestone on the Prime line, or the Prime line itself. Drag to pan, scroll to zoom.</p>
              <div className="simple-menu-list">
                <button className="btn btn-secondary btn-sm" onClick={() => game.select({ kind: 'prime', id: 'prime' })}>
                  <Icon name="sun" size={14} /> Inspect Prime Continuum
                </button>
                <button className="btn btn-secondary btn-sm" onClick={onOpenOverview}>
                  <Icon name="grid" size={14} /> Open Overview
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}

function BranchInspector({ branch, onRequestTerminate }: { branch: Branch; onRequestTerminate: (id: string) => void }) {
  const game = useGame();
  const state = game.state!;
  const summary = getEconomySummary(state);
  const stats = summary.branchStats.find((s) => s.id === branch.id) ?? getBranchStats(state, branch);
  const type = BRANCH_TYPES[branch.typeId];
  const color = getBranchColor(branch, stats);
  const typeColor = type.color;
  const related = getTerminationBoostTargets(state, branch.id);
  const stabiliseCost = getStabiliseCost(branch, state.time);
  const stabiliseGain = getStabiliseRestore(state, branch);
  const stabReason = getStabiliseBlockReason(state, branch.id);
  const fatigued = getStabiliseHeat(state, branch) >= 0.05;
  const containReason = getContainmentBlockReason(state, branch.id);
  const rooted = state.time - branch.createdAt >= BALANCE.treeRootingSeconds;
  const suggestStabilise = branch.anomalySeverity > 0 || branch.stability < stats.stabilityEq - 4;

  const upgradeRow = (id: 'amplify' | 'reinforce') => {
    const def = UPGRADES[id];
    const level = branch.upgrades[id];
    const cost = getUpgradeCost(branch.typeId, id, level, state.mode);
    const reason = getUpgradeBlockReason(state, branch.id, id);
    return (
      <button
        key={id}
        className="simple-action-btn"
        disabled={Boolean(reason)}
        title={reason ?? `${def.description} (${def.effect})`}
        onClick={() => game.buyUpgrade(branch.id, id)}
      >
        <span className="action-name">{def.name} <small>Lv {level}/{def.maxLevel}</small></span>
        <span className="action-sub">{level >= def.maxLevel ? 'Max level' : `${cost} CE · ${def.effect}`}</span>
        {reason && <span className="action-reason">{reason}</span>}
      </button>
    );
  };

  return (
    <div className="panel-scroll">
      <div className="inspector-head">
        <div className="inspector-id-line">
          <Pill color={typeColor} className="tiny-pill">{type.name.toUpperCase()}</Pill>
          <span className="mono">{rooted ? 'ROOTED' : `ROOTING ${Math.max(0, Math.ceil(BALANCE.treeRootingSeconds - (state.time - branch.createdAt)))}s`}</span>
        </div>
        <h3 className="inspector-name" style={{ color }}>{branch.name}</h3>
        <p className="inspector-flavor">{type.description}</p>
      </div>

      {branch.anomalySeverity > 0 && (
        <div className="notice notice-warning">
          <Icon name="warning" size={14} />
          <span>Anomaly severity {branch.anomalySeverity}: income and stability are lower. It worsens if ignored. Stabilise or isolate this timeline.</span>
        </div>
      )}
      {branch.contained && (
        <div className="notice notice-info">
          <Icon name="shield" size={14} />
          <span>Isolated: no income, load ×{BALANCE.containmentLoadFactor}, anomaly paused. Stability recovers. Release at {BALANCE.containmentReleaseStability}% or more.</span>
        </div>
      )}
      {stats.boosted && (
        <div className="notice notice-gold">
          <Icon name="star" size={14} />
          <span>Resonance boost: +{Math.round((BALANCE.terminateBoostIncomeMult - 1) * 100)}% income for {Math.max(0, Math.ceil(branch.boostUntil - state.time))}s.</span>
        </div>
      )}

      <section className="inspector-section">
        <div className="section-label">TIMELINE STATUS</div>
        <div className="simple-stability-row">
          <Bar value={stats.stability} color={color} height={6} danger={stats.stability < 30} />
          <span className="mono">{Math.round(stats.stability)}% / eq {Math.round(stats.stabilityEq)}%</span>
        </div>
        <div className="kv-grid">
          <div><span>Net income</span><strong className={`mono ${stats.netIncome >= 0 ? 'positive' : 'negative'}`}>{formatRate(stats.netIncome)}</strong></div>
          <div><span>Gross income</span><strong className="mono">{formatRate(stats.grossIncome)}</strong></div>
          <div><span>Maintenance</span><strong className="mono">{stats.maintenance.toFixed(2)}/s</strong></div>
          <div><span>Load</span><strong className="mono">{stats.load.toFixed(1)} units</strong></div>
          <div><span>Anomaly risk</span><strong className="mono">{branch.contained ? 'Paused' : `${(stats.anomalyRisk * 6000).toFixed(1)}% / min`}</strong></div>
          <div><span>Age</span><strong className="mono">{Math.floor(stats.age)}s</strong></div>
        </div>
      </section>

      <section className="inspector-section">
        <div className="section-label">ACTIONS</div>
        <div className="simple-actions">
          <button
            className={`simple-action-btn ${suggestStabilise ? 'recommended' : ''}`}
            disabled={Boolean(stabReason)}
            title={stabReason ?? 'Works on any timeline. Quick repeated use costs more and restores less.'}
            onClick={() => game.stabilise(branch.id)}
          >
            <span className="action-name"><Icon name="shield" size={13} /> Stabilise {suggestStabilise ? <small>NEXT</small> : null}</span>
            <span className="action-sub">
              {stabiliseCost} CE · +{stabiliseGain}% stability{branch.anomalySeverity > 0 ? ' · clears 1 anomaly level' : ''}{fatigued ? ' · fatigued' : ''}
            </span>
            {stabReason && <span className="action-reason">{stabReason}</span>}
          </button>
          {upgradeRow('amplify')}
          {upgradeRow('reinforce')}
          <button
            className="simple-action-btn"
            disabled={Boolean(containReason)}
            title={containReason ?? (branch.contained ? 'Release from isolation' : 'Isolate this timeline')}
            onClick={() => game.toggleContainment(branch.id)}
          >
            <span className="action-name"><Icon name={branch.contained ? 'play' : 'lock'} size={13} /> {branch.contained ? 'Release' : 'Isolate'}</span>
            <span className="action-sub">
              {branch.contained ? `Release requires stability ≥ ${BALANCE.containmentReleaseStability}%` : `No income · load ×${BALANCE.containmentLoadFactor} · anomaly paused · stability recovers`}
            </span>
            {containReason && <span className="action-reason">{containReason}</span>}
          </button>
        </div>
      </section>

      <section className="inspector-section">
        <div className="section-label">PRUNE</div>
        <button
          className="simple-action-btn danger"
          title="Terminate this timeline"
          onClick={() => onRequestTerminate(branch.id)}
        >
          <span className="action-name"><Icon name="trash" size={13} /> Terminate</span>
          <span className="action-sub">
            Salvage +{getTerminateSalvage(branch)} CE · boosts {related.length} related · relieves {BALANCE.growthStrainPruneRelief} strain
          </span>
        </button>
      </section>

      <div className="simple-menu-list row">
        <button className="btn btn-secondary btn-sm" onClick={() => game.focusBranch(branch.id)}>Focus camera</button>
      </div>
    </div>
  );
}

function EventInspector({ eventId }: { eventId: string }) {
  const game = useGame();
  const state = game.state!;
  const event = EVENT_BY_ID[eventId];
  if (!event) return <div className="panel-scroll"><div className="empty-note">Milestone not found.</div></div>;
  return (
    <div className="panel-scroll">
      <div className="inspector-head">
        <div className="inspector-id-line"><Pill color="var(--gold)" className="tiny-pill">MILESTONE</Pill><span className="mono">{event.dateLabel}</span></div>
        <h3 className="inspector-name gold-text">{event.title}</h3>
        <p className="inspector-flavor">{event.description}</p>
      </div>
      <section className="inspector-section">
        <div className="section-label">CREATE A DIVERGENCE HERE</div>
        <div className="simple-actions">
          {event.outcomes.map((outcome) => {
            const type = BRANCH_TYPES[outcome.branchType];
            const reason = getOutcomeBlockReason(state, event.id, outcome.id);
            return (
              <button
                key={outcome.id}
                className="simple-action-btn"
                disabled={Boolean(reason)}
                title={reason ?? `Create ${outcome.title}`}
                onClick={() => game.createBranch(event.id, outcome.id)}
              >
                <span className="action-name" style={{ color: type.color }}>{outcome.title} <small>{type.short}</small></span>
                <span className="action-sub">{outcome.description}</span>
                {reason ? <span className="action-reason">{reason}</span> : <span className="action-sub">{type.baseIncome} CE/s base · load {type.load}</span>}
              </button>
            );
          })}
        </div>
      </section>
      <button className="btn btn-secondary btn-sm" onClick={() => game.focusEvent(event.id)}>Focus milestone</button>
    </div>
  );
}

function PrimeInspector({ onOpenOverview }: { onOpenOverview: () => void }) {
  const game = useGame();
  const state = game.state!;
  const summary = getEconomySummary(state);
  const tree = summary.tree;
  const load = summary.load;
  const strainColor =
    tree.status === 'overextended' ? 'var(--danger)' : tree.status === 'strained' ? 'var(--warn)' : tree.status === 'growing' ? 'var(--gold)' : 'var(--teal)';
  return (
    <div className="panel-scroll">
      <div className="inspector-head prime-head">
        <div className="inspector-id-line"><Pill color="var(--gold)" className="tiny-pill">PRIME CONTINUUM</Pill><span className="mono">ID PRIME-000</span></div>
        <h3 className="inspector-name gold-text">The Golden Line</h3>
        <p className="inspector-flavor">The main timeline. It cannot be terminated. If its stability reaches zero, the run ends.</p>
      </div>
      <section className="inspector-section">
        <div className="section-label">BASELINE</div>
        <div className="kv-grid">
          <div><span>Game mode</span><strong className="mono">{GAME_MODES[state.mode]?.name ?? 'Normal'}</strong></div>
          <div><span>Prime energy</span><strong className="mono">{formatRate(summary.primeIncome)}</strong></div>
          <div><span>Global net income</span><strong className={`mono ${summary.netPerSecond >= 0 ? 'positive' : 'negative'}`}>{formatRate(summary.netPerSecond)}</strong></div>
          <div><span>Global stability</span><strong className="mono">{Math.round(state.stability)}%</strong></div>
          <div><span>Stability target</span><strong className="mono">{Math.round(summary.stabilityTarget)}%</strong></div>
          <div><span>Continuum load</span><strong className="mono" style={{ color: load.color }}>{load.percent}% · {load.label}</strong></div>
          <div><span>Timelines</span><strong className="mono">{state.branches.length}</strong></div>
        </div>
      </section>
      <section className="inspector-section">
        <div className="section-label">CONTINUUM TREE · <span style={{ color: strainColor }}>{tree.label}</span></div>
        <div className="kv-grid">
          <div><span>Tree vigor</span><strong className="mono">{tree.rooted.toFixed(1)} ({tree.mature} rooted · {tree.young} young)</strong></div>
          <div><span>Growth strain</span><strong className="mono" style={{ color: strainColor }}>{Math.round(tree.effectiveStrain)}%</strong></div>
          <div><span>Prime income multiplier</span><strong className="mono">×{tree.primeIncomeMult.toFixed(2)}</strong></div>
          <div><span>Tree stability bonus</span><strong className="mono">+{tree.vigorStabilityBonus.toFixed(1)} target</strong></div>
          <div><span>Anomaly risk multiplier</span><strong className="mono">×{tree.anomalyRiskMult.toFixed(2)}</strong></div>
          <div><span>Strain penalty</span><strong className="mono">−{Math.round(tree.primeIncomePenalty * 100)}% Prime · −{tree.stabilityPenalty.toFixed(1)} target</strong></div>
        </div>
        {(tree.status === 'strained' || tree.status === 'overextended') && (
          <div className="notice notice-warning">
            <Icon name="warning" size={14} />
            <span>Overextension: wait for strain to fade, let branches root, or terminate a weak timeline to relieve {BALANCE.growthStrainPruneRelief} strain.</span>
          </div>
        )}
      </section>
      <button className="btn btn-secondary btn-sm" onClick={onOpenOverview}><Icon name="grid" size={14} /> Open Overview</button>
    </div>
  );
}
