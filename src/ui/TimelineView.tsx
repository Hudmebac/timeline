import { useEffect, useRef } from 'react';
import { TimelineRenderer } from '../render/TimelineRenderer';
import { Icon } from './common';
import { useGame } from './hooks';

export function TimelineView({
  leftCollapsed,
  rightCollapsed,
  onShowLeft,
  onShowRight,
  onOpenPause,
}: {
  leftCollapsed: boolean;
  rightCollapsed: boolean;
  onShowLeft: () => void;
  onShowRight: () => void;
  onOpenPause: () => void;
}) {
  const game = useGame();
  const state = game.state;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let renderer: TimelineRenderer | null = null;
    try {
      renderer = new TimelineRenderer(canvas, {
        getState: () => game.state,
        getSelection: () => game.selection,
        onSelect: (sel) => game.select(sel),
        getSettings: () => game.settings,
        onFps: (fps) => {
          game.fps = fps;
        },
      });
      game.attachRenderer(renderer);
    } catch (error) {
      console.error('Timeline renderer failed to start:', error);
    }
    return () => {
      game.attachRenderer(null);
      renderer?.destroy();
    };
  }, [game]);

  if (!state) return null;
  const anomalyCount = state.branches.filter((b) => b.anomalySeverity > 0).length;

  return (
    <div className="timeline-view">
      <canvas ref={canvasRef} className="timeline-canvas" />

      <div className="viewport-left-controls">
        {leftCollapsed && (
          <button className="viewport-chip-btn" onClick={onShowLeft} title="Show control panel">
            <Icon name="chevronRight" size={15} /> Controls
          </button>
        )}
        {rightCollapsed && (
          <button className="viewport-chip-btn" onClick={onShowRight} title="Show inspector">
            <Icon name="chevronLeft" size={15} /> Inspector
          </button>
        )}
      </div>

      <div className="camera-controls">
        <button className="cam-btn" onClick={() => game.zoomBy(1.25)} title="Zoom in" aria-label="Zoom in">
          <Icon name="zoomIn" size={18} />
        </button>
        <button className="cam-btn" onClick={() => game.zoomBy(0.8)} title="Zoom out" aria-label="Zoom out">
          <Icon name="zoomOut" size={18} />
        </button>
        <span className="cam-divider" />
        <button className="cam-btn wide" onClick={() => game.resetView()} title="Return camera to Prime">
          <Icon name="sun" size={16} /> <span>RETURN TO PRIME</span>
        </button>
        <button
          className="cam-btn wide anomaly-jump-btn"
          disabled={anomalyCount === 0}
          onClick={() => game.focusNextAnomaly()}
          title={anomalyCount > 0 ? 'Jump to the next anomaly' : 'No anomalies'}
        >
          <Icon name="warning" size={15} />
          <span>{anomalyCount > 0 ? `ANOMALY ${anomalyCount} · NEXT` : 'NO ANOMALIES'}</span>
        </button>
        <button className="cam-btn" onClick={() => game.select({ kind: 'prime', id: 'prime' })} title="Inspect Prime Continuum" aria-label="Inspect Prime">
          <Icon name="search" size={16} />
        </button>
      </div>

      <div className="viewport-hint">
        <span className="mono">DRAG TO PAN</span>
        <span className="mono">SCROLL TO ZOOM</span>
        <span className="mono">CLICK TO INSPECT</span>
      </div>

      {game.settings.showFps && <div className="fps-indicator mono">{game.fps} FPS</div>}

      {state.paused && !state.collapsed && (
        <button className="paused-overlay-chip" onClick={onOpenPause} title="Open pause menu">
          <Icon name="pause" size={13} /> PAUSED — OPEN MENU
        </button>
      )}
    </div>
  );
}
