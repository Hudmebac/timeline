import { useEffect, useRef, useState } from 'react';
import { BALANCE } from '../game/balance';
import { getEconomySummary } from '../game/economy';
import { Icon } from './common';
import { EventConsole } from './EventConsole';
import { GameOverModal, NewRunConfirmModal, PauseMenuModal, TerminateConfirmModal } from './GameModals';
import { Inspector } from './Inspector';
import { LeftPanel, type LeftTab } from './LeftPanel';
import { SettingsModal } from './Overlays';
import { TimelineView } from './TimelineView';
import { TopBar } from './TopBar';
import { useGame } from './hooks';

type LocalModal =
  | null
  | { type: 'settings' }
  | { type: 'menu' }
  | { type: 'newrun' }
  | { type: 'terminate'; branchId: string };

export function GameScreen() {
  const game = useGame();
  const state = game.state;
  const narrow = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 760px)').matches;
  const [leftTab, setLeftTab] = useState<LeftTab>('create');
  // On narrow screens both panels are overlay drawers: start closed and open one at a time.
  const [leftCollapsed, setLeftCollapsed] = useState(narrow);
  const [rightCollapsed, setRightCollapsed] = useState(narrow);
  const [consoleCollapsed, setConsoleCollapsed] = useState(true);
  const [modal, setModal] = useState<LocalModal>(null);
  const resumeOnClose = useRef(false);

  const collapsed = Boolean(state?.collapsed);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 760px)');
    const sync = () => {
      setLeftCollapsed(mq.matches);
      setRightCollapsed(mq.matches);
    };
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const leftCollapsedRef = useRef(leftCollapsed);
  leftCollapsedRef.current = leftCollapsed;
  const lastSelection = useRef(game.selection);
  useEffect(() => {
    const changed = game.selection !== lastSelection.current;
    lastSelection.current = game.selection;
    if (!changed || !game.selection) return;
    // On narrow screens the Inspector opens on selection only when the Controls drawer is closed.
    if (narrow() && leftCollapsedRef.current) setRightCollapsed(false);
  }, [game.selection]);

  const showLeftPanel = () => {
    if (narrow()) setRightCollapsed(true);
    setLeftCollapsed(false);
  };

  const showRightPanel = () => {
    if (narrow()) setLeftCollapsed(true);
    setRightCollapsed(false);
  };

  const openPause = () => {
    const s = game.state;
    if (!s) return;
    if (!s.paused && !s.collapsed) game.togglePause();
    resumeOnClose.current = true;
    setModal({ type: 'menu' });
  };

  const closeModal = () => {
    setModal(null);
    if (resumeOnClose.current) {
      resumeOnClose.current = false;
      const s = game.state;
      if (s && s.paused && !s.collapsed && game.screen === 'game') game.togglePause();
    }
  };

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (modal || collapsed) return;
      const s = game.state;
      if (!s || game.screen !== 'game') return;
      if (e.code === 'Space') {
        e.preventDefault();
        game.togglePause();
      } else if (['1', '2', '3', '4'].includes(e.key)) {
        game.setSpeed(Number(e.key));
      } else if (e.key === 'Escape') {
        game.select(null);
      } else if (e.key === 'r' || e.key === 'R') {
        game.resetView();
      } else if (e.key === 'a' || e.key === 'A') {
        game.focusNextAnomaly();
      } else if (e.key === '/') {
        e.preventDefault();
        openPause();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [modal, collapsed, game]);

  if (!state) return null;

  const summary = getEconomySummary(state);
  const collapseActive = state.collapseWarned && !state.collapsed;
  const lowStability = !collapseActive && !state.collapsed && state.stability < 35;
  const atZero = state.stability <= 0.5;
  const collapseSeconds = Math.max(0, Math.ceil(BALANCE.convergenceCountdown - state.collapseTimer));
  const weakest = state.branches
    .filter((b) => !b.contained)
    .sort((a, b) => b.anomalySeverity - a.anomalySeverity || a.stability - b.stability || a.id.localeCompare(b.id))[0];

  return (
    <div className={`game-screen ${narrow() && (!leftCollapsed || !rightCollapsed) ? 'mobile-drawer-open' : ''}`}>
      <TopBar onOpenMenu={openPause} onOpenSettings={() => setModal({ type: 'settings' })} />

      {(collapseActive || lowStability) && (
        <div className={`crisis-bar ${collapseActive ? 'danger' : 'warn'}`} role="alert" aria-live="assertive">
          <Icon name="warning" size={18} />
          <div className="crisis-main">
            <span className="crisis-kicker">
              {collapseActive
                ? atZero
                  ? `TOTAL CONVERGENCE IN ${collapseSeconds}s`
                  : `RECOVERING · ${Math.round(state.stability)}%`
                : `STABILITY LOW · ${Math.round(state.stability)}%`}
            </span>
            <span className="crisis-text">
              {collapseActive
                ? atZero
                  ? `Stability is at zero. Reach ${BALANCE.convergenceRecoverThreshold}% to cancel the collapse. Target ${Math.round(summary.stabilityTarget)}%. Stabilise, isolate or terminate timelines.`
                  : `Reach ${BALANCE.convergenceRecoverThreshold}% to cancel the collapse countdown. Target ${Math.round(summary.stabilityTarget)}%. Stabilise, isolate or terminate timelines.`
                : `Target ${Math.round(summary.stabilityTarget)}%. Stabilise weak timelines, clear anomalies, or terminate one to relieve load.`}
            </span>
          </div>
          {weakest && (
            <button
              className="crisis-btn"
              onClick={() => {
                if (narrow()) showRightPanel();
                game.focusWeakestBranch();
              }}
              title="Select the weakest timeline"
            >
              <span>FIX: {weakest.name.length > 28 ? `${weakest.name.slice(0, 27)}…` : weakest.name}</span>
              <Icon name="arrowRight" size={13} />
            </button>
          )}
        </div>
      )}

      <div className="game-body">
        {!leftCollapsed && (
          <LeftPanel tab={leftTab} onTabChange={setLeftTab} onCollapse={() => setLeftCollapsed(true)} />
        )}

        <TimelineView
          leftCollapsed={leftCollapsed}
          rightCollapsed={rightCollapsed}
          onShowLeft={showLeftPanel}
          onShowRight={showRightPanel}
          onOpenPause={openPause}
        />

        {narrow() && (!leftCollapsed || !rightCollapsed) && (
          <button
            className="drawer-backdrop"
            aria-label="Close panel"
            onClick={() => {
              setLeftCollapsed(true);
              setRightCollapsed(true);
            }}
          />
        )}

        {!rightCollapsed && (
          <Inspector
            onCollapse={() => setRightCollapsed(true)}
            onRequestTerminate={(branchId) => setModal({ type: 'terminate', branchId })}
            onOpenOverview={() => {
              showLeftPanel();
              setLeftTab('overview');
            }}
          />
        )}
      </div>

      <EventConsole collapsed={consoleCollapsed} onToggle={() => setConsoleCollapsed((v) => !v)} />

      {!collapsed && modal?.type === 'settings' && <SettingsModal onClose={closeModal} />}
      {!collapsed && modal?.type === 'terminate' && (
        <TerminateConfirmModal branchId={modal.branchId} onClose={closeModal} />
      )}
      {!collapsed && modal?.type === 'menu' && (
        <PauseMenuModal
          onClose={closeModal}
          onOpenSettings={() => setModal({ type: 'settings' })}
          onNewRun={() => setModal({ type: 'newrun' })}
        />
      )}
      {!collapsed && modal?.type === 'newrun' && (
        <NewRunConfirmModal
          onCancel={() => setModal({ type: 'menu' })}
          onConfirm={() => {
            resumeOnClose.current = false;
            setModal(null);
            game.startNewGame();
          }}
        />
      )}
      {collapsed && <GameOverModal />}
    </div>
  );
}
