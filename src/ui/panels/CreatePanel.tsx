import { BALANCE, BRANCH_TYPES, ERAS, ERA_BY_ID, GAME_MODES } from '../../game/balance';
import { formatRate, getCreateCost, getEconomySummary, getTypeLoad } from '../../game/economy';
import { getOutcomeBlockReason } from '../../game/engine';
import { HISTORY_EVENTS } from '../../game/history';
import { Bar, Icon, Pill } from '../common';
import { useGame } from '../hooks';

export function CreatePanel() {
  const game = useGame();
  const state = game.state;
  if (!state) return null;
  const summary = getEconomySummary(state);
  const tree = summary.tree;
  const load = summary.load;
  const mode = GAME_MODES[state.mode] ?? GAME_MODES.normal;
  const era = ERA_BY_ID[state.era];
  const nextEra = ERAS.find((e) => e.id > state.era) ?? null;

  return (
    <div className="panel-scroll">
      <div className="panel-intro">
        <div className="panel-intro-title">CREATE A DIVERGENCE</div>
        <p>Pick a milestone and one outcome. Each timeline adds income and load, and adds strain to the tree.</p>
        <div className="plan-strip">
          <div className="plan-card">
            <span className="plan-label">NEXT ERA</span>
            {nextEra ? (
              <>
                <strong className="mono">{Math.max(0, Math.ceil(nextEra.lifetimeThreshold - state.lifetimeCE))} CE to {nextEra.name}</strong>
                <Bar value={(state.lifetimeCE / nextEra.lifetimeThreshold) * 100} color={nextEra.color} height={5} />
                <small>{era.name} · lifetime CE {Math.floor(state.lifetimeCE)} / {nextEra.lifetimeThreshold}</small>
              </>
            ) : (
              <>
                <strong className="mono">Final era reached</strong>
                <Bar value={100} color={era.color} height={5} />
                <small>{era.name} · lifetime CE {Math.floor(state.lifetimeCE)}</small>
              </>
            )}
          </div>
          <div className="plan-card">
            <span className="plan-label">CONTINUUM LOAD</span>
            <strong className="mono" style={{ color: load.color }}>{load.percent}% · {load.label}</strong>
            <Bar value={load.percent} color={load.color} height={5} danger={load.ratio > 1} />
            <small>{load.totalLoad.toFixed(0)} / {load.capacity} units · income ×{load.efficiency.toFixed(2)}</small>
          </div>
        </div>
        <div className={`tree-hint ${tree.status}`}>
          <Icon name="layers" size={13} />
          <span>
            Tree vigor <strong className="mono">{tree.rooted.toFixed(1)}</strong> · Prime income ×{tree.primeIncomeMult.toFixed(2)} · Anomaly risk ×{tree.anomalyRiskMult.toFixed(2)} · Strain{' '}
            <strong className="mono">{Math.round(tree.effectiveStrain)}%</strong> ({tree.label.toLowerCase()}). Each new branch adds {(BALANCE.growthStrainPerBranch * mode.strainMult).toFixed(1)} strain on {mode.name} mode; it fades over time.
          </span>
        </div>
      </div>

      <div className="origin-list">
        {HISTORY_EVENTS.map((event) => {
          const lockedByEra = event.outcomes.every((o) => BRANCH_TYPES[o.branchType].minEra > state.era);
          return (
            <section key={event.id} className="origin-card">
              <header className="origin-head">
                <div>
                  <div className="origin-title">{event.title}</div>
                  <div className="origin-meta">
                    <span className="mono">{event.dateLabel}</span>
                    <span className="dot-sep">·</span>
                    <span style={{ color: ERA_BY_ID[event.era].color }}>{ERA_BY_ID[event.era].short}</span>
                    {lockedByEra && <Pill color="var(--muted)" className="tiny-pill">LOCKED</Pill>}
                  </div>
                </div>
              </header>
              <p className="origin-desc">{event.description}</p>
              <div className="outcome-list">
                {event.outcomes.map((outcome) => {
                  const type = BRANCH_TYPES[outcome.branchType];
                  const reason = getOutcomeBlockReason(state, event.id, outcome.id);
                  const cost = getCreateCost(state, outcome.branchType);
                  const approx = type.baseIncome * (outcome.incomeMult ?? 1) * (type.baseStability / 100) * mode.incomeMult;
                  const load = getTypeLoad(outcome.branchType, outcome.loadMult ?? 1, state.mode);
                  return (
                    <div key={outcome.id} className="outcome-row" style={{ ['--type-color' as string]: type.color }}>
                      <div className="outcome-main">
                        <div className="outcome-title-row">
                          <span className="outcome-title">{outcome.title}</span>
                          <span className="type-tag" style={{ color: type.color, borderColor: `${type.color}55` }}>{type.short}</span>
                        </div>
                        <p className="outcome-desc">{outcome.description}</p>
                        <div className="outcome-stats">
                          <span className="stat-chip mono" title="Approximate gross CE/s at full stability">~{formatRate(approx)}</span>
                          <span className="stat-chip mono" title="Load added">LOAD {load.toFixed(1)}</span>
                          <span className={`stat-chip mono ${state.ce >= cost ? 'ok' : 'bad'}`} title="Cost">{cost} CE</span>
                        </div>
                        {reason && (
                          <div className="outcome-block-reason"><Icon name="lock" size={11} /> {reason}</div>
                        )}
                      </div>
                      <button
                        className="btn btn-primary btn-xs outcome-btn"
                        disabled={Boolean(reason)}
                        title={reason ?? `Create: ${outcome.title}`}
                        onClick={() => game.createBranch(event.id, outcome.id)}
                      >
                        <Icon name="plus" size={13} /> Create
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
        <div className="simple-footnote">
          Eras unlock by lifetime CE: {ERAS.map((e) => `${e.name} at ${e.lifetimeThreshold}`).join(' · ')}.
        </div>
      </div>
    </div>
  );
}
