import { useEffect, useRef, useState } from 'react';
import { GAME_MODES } from '../game/balance';
import { MenuSceneRenderer } from '../render/MenuScene';
import { Icon } from './common';
import { useGame } from './hooks';
import { NewRunConfirmModal } from './GameModals';
import { ModePicker } from './ModePicker';
import { SettingsModal } from './Overlays';

export function MainMenu() {
  const game = useGame();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showNewRun, setShowNewRun] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let renderer: MenuSceneRenderer | null = null;
    try {
      renderer = new MenuSceneRenderer(canvas, () => game.settings);
    } catch (error) {
      console.error('Menu scene failed to start:', error);
    }
    return () => renderer?.destroy();
  }, [game]);

  const hasSave = game.hasSavedGame();
  const selectedMode = GAME_MODES[game.selectedMode];

  return (
    <div className="menu-screen">
      <canvas ref={canvasRef} className="menu-canvas" aria-hidden="true" />
      <div className="menu-vignette" aria-hidden="true" />
      <div className="menu-overlay">
        <header className="menu-top">
          <div className="menu-brand">
            <span className="menu-emblem" aria-hidden="true">
              <span className="emblem-core" />
            </span>
            <div>
              <div className="menu-brand-line">HELIOS DIRECTORATE</div>
              <div className="menu-brand-sub">OBSERVATION TERMINAL 07 // PRIME CONTINUUM</div>
            </div>
          </div>
          <div className="menu-top-right">
            <button
              className="menu-chip-btn"
              onClick={() => game.updateSettings({ muted: !game.settings.muted })}
              title={game.settings.muted ? 'Unmute audio' : 'Mute audio'}
            >
              <Icon name="speaker" size={14} />
              <span>{game.settings.muted ? 'AUDIO OFF' : 'AUDIO READY'}</span>
            </button>
            <button className="menu-chip-btn" onClick={() => setShowSettings(true)} title="Settings">
              <Icon name="settings" size={14} />
              <span>SETTINGS</span>
            </button>
          </div>
        </header>

        <main className="menu-main">
          <div className="menu-title-wrap">
            <div className="menu-kicker">
              <span className="kicker-line" />
              <span>DIRECTORATE ARCHIVE // YEAR 9,412 OF OBSERVATION</span>
              <span className="kicker-line" />
            </div>
            <h1 className="title-helios" aria-label="Helios">HELIOS</h1>
            <div className="title-timelines">
              <span className="title-rule" />
              <span className="title-timelines-text">TIMELINES</span>
              <span className="title-rule" />
            </div>
            <p className="menu-tagline">“Every Possibility Has a Price.”</p>
          </div>

          <ModePicker hint={hasSave ? 'Used only when you start a new run.' : undefined} />

          <div className="menu-actions">
            <button className="menu-play" onClick={() => game.play()}>
              <span className="menu-play-glyph"><Icon name="play" size={26} /></span>
              <span className="menu-play-text">
                <strong>PLAY GAME</strong>
                <small>{hasSave ? 'Continue your saved Continuum' : `Begin a new ${selectedMode.name.toLowerCase()} run`}</small>
              </span>
              <span className="menu-play-arrow"><Icon name="arrowRight" size={20} /></span>
            </button>

            <div className="menu-alt-col">
              {hasSave && (
                <button className="menu-alt" onClick={() => setShowNewRun(true)}>
                  <span className="menu-alt-icon"><Icon name="refresh" size={20} /></span>
                  <span className="menu-alt-text">
                    <strong>NEW RUN</strong>
                    <small>Start on {selectedMode.name} mode</small>
                  </span>
                </button>
              )}
              <button className="menu-alt" onClick={() => game.goTo('howto')}>
                <span className="menu-alt-icon"><Icon name="eye" size={20} /></span>
                <span className="menu-alt-text">
                  <strong>HOW TO PLAY</strong>
                  <small>The core loop in five steps</small>
                </span>
              </button>
            </div>
          </div>
        </main>

        <footer className="menu-foot">
          <span>TypeScript · React · Canvas 2D · Local saves</span>
        </footer>
      </div>
      {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}
      {showNewRun && (
        <NewRunConfirmModal
          onCancel={() => setShowNewRun(false)}
          onConfirm={() => {
            setShowNewRun(false);
            game.startNewGame();
          }}
        />
      )}
    </div>
  );
}
