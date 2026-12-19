import { BALANCE, GAME_MODES } from '../game/balance';
import { getEconomySummary } from '../game/economy';
import { getTerminateSalvage, getTerminationBoostTargets } from '../game/engine';
import { loadFromStorage } from '../game/save';
import { Modal, Icon } from './common';
import { useGame } from './hooks';
import { ModePicker } from './ModePicker';

export function TerminateConfirmModal({ branchId, onClose }: { branchId: string; onClose: () => void }) {
  const game = useGame();
  const state = game.state;
  if (!state) return null;
  const branch = state.branches.find((b) => b.id === branchId);
  if (!branch) return null;
  const salvage = getTerminateSalvage(branch);
  const related = getTerminationBoostTargets(state, branchId);
  const summary = getEconomySummary(state);
  const stats = summary.branchStats.find((s) => s.id === branchId);

  return (
    <Modal
      kicker="TERMINATE TIMELINE"
      title={`Close ${branch.name}?`}
      onClose={onClose}
      size="sm"
      footer={
        <>
          <button className="btn btn-secondary btn-sm" onClick={onClose}>Cancel</button>
          <button
            className="btn btn-danger btn-sm"
            onClick={() => {
              game.terminateBranch(branchId);
              onClose();
            }}
          >
            <Icon name="trash" size={14} /> Terminate
          </button>
        </>
      }
    >
      <p className="simple-text">
        This timeline is removed for good. You get salvage CE and free its load. Related timelines (same milestone or same type) get a resonance boost.
      </p>
      <div className="kv-grid">
        <div><span>Salvage returned</span><strong className="mono">+{salvage} CE</strong></div>
        <div><span>Net income lost</span><strong className="mono">{stats ? stats.netIncome.toFixed(2) : '0.00'}/s</strong></div>
        <div><span>Load released</span><strong className="mono">{stats ? stats.load.toFixed(1) : '0'} units</strong></div>
        <div><span>Related timelines boosted</span><strong className="mono">{related.length}</strong></div>
      </div>
      {related.length > 0 && (
        <div className="notice notice-gold">
          <Icon name="star" size={14} />
          <span>
            {related.length} related timeline{related.length > 1 ? 's' : ''} gain +{BALANCE.terminateBoostStability}% stability and +{Math.round((BALANCE.terminateBoostIncomeMult - 1) * 100)}% income for {BALANCE.terminateBoostDuration}s.
          </span>
        </div>
      )}
      <p className="simple-text muted">Pruning also relieves {BALANCE.growthStrainPruneRelief} growth strain.</p>
    </Modal>
  );
}

export function NewRunConfirmModal({ onCancel, onConfirm }: { onCancel: () => void; onConfirm: () => void }) {
  const game = useGame();
  const saved = game.state && !game.state.collapsed ? game.state : loadFromStorage().state ?? null;
  const selected = GAME_MODES[game.selectedMode] ?? GAME_MODES.normal;
  const savedMode = saved ? GAME_MODES[saved.mode] ?? GAME_MODES.normal : null;
  return (
    <Modal
      kicker="START A NEW RUN"
      title="Replace current run?"
      onClose={onCancel}
      size="sm"
      footer={
        <>
          <button className="btn btn-secondary btn-sm" onClick={onCancel}>Cancel</button>
          <button className="btn btn-primary btn-sm" onClick={onConfirm}>
            <Icon name="refresh" size={14} /> Start new {selected.name} run
          </button>
        </>
      }
    >
      <p className="simple-text">A new run replaces your saved run. This cannot be undone.</p>
      {saved && savedMode && (
        <div className="kv-grid">
          <div><span>Current run</span><strong className="mono">{savedMode.name}</strong></div>
          <div><span>Observation time</span><strong className="mono">{Math.floor(saved.stats.totalTime)}s</strong></div>
          <div><span>Timelines</span><strong className="mono">{saved.branches.length}</strong></div>
          <div><span>Lifetime CE</span><strong className="mono">{Math.floor(saved.lifetimeCE)}</strong></div>
        </div>
      )}
      <ModePicker hint="This mode applies to the new run." />
    </Modal>
  );
}

export function PauseMenuModal({
  onClose,
  onOpenSettings,
  onNewRun,
}: {
  onClose: () => void;
  onOpenSettings: () => void;
  onNewRun: () => void;
}) {
  const game = useGame();
  return (
    <Modal kicker="SIMULATION PAUSED" title="Pause menu" onClose={onClose} size="sm">
      <ModePicker hint="This mode applies when you start a new run." />
      <div className="simple-menu-list">
        <button className="btn btn-primary" onClick={onClose}>Resume</button>
        <button className="btn btn-secondary" onClick={() => game.saveNow()}><Icon name="save" size={15} /> Save now</button>
        <button className="btn btn-secondary" onClick={onOpenSettings}><Icon name="settings" size={15} /> Settings</button>
        <button className="btn btn-secondary" onClick={onNewRun}><Icon name="refresh" size={15} /> Start a new run</button>
        <button className="btn btn-secondary" onClick={() => game.goTo('howto')}><Icon name="eye" size={15} /> How to play</button>
        <button className="btn btn-ghost" onClick={() => game.goToMenu()}><Icon name="arrowLeft" size={15} /> Main menu</button>
      </div>
      <p className="simple-text muted">Progress saves automatically every 12 seconds and when you leave.</p>
    </Modal>
  );
}

export function GameOverModal() {
  const game = useGame();
  const state = game.state;
  if (!state) return null;
  return (
    <Modal kicker="TOTAL CONVERGENCE" title="The Continuum collapsed" dismissable={false} size="sm">
      <p className="simple-text">
        Stability reached zero and did not recover in time. The branches are gone, but a new run starts clean.
      </p>
      <div className="kv-grid">
        <div><span>Observation time</span><strong className="mono">{Math.floor(state.stats.totalTime)}s</strong></div>
        <div><span>Lifetime CE</span><strong className="mono">{Math.floor(state.lifetimeCE)}</strong></div>
        <div><span>Timelines created</span><strong className="mono">{state.stats.branchesCreated}</strong></div>
        <div><span>Anomalies cleared</span><strong className="mono">{state.stats.anomaliesResolved}</strong></div>
      </div>
      <ModePicker hint="Choose a mode for the next run." />
      <div className="simple-menu-list row">
        <button className="btn btn-primary" onClick={() => game.startNewGame()}>New run</button>
        <button className="btn btn-secondary" onClick={() => game.goToMenu()}>Main menu</button>
      </div>
    </Modal>
  );
}
