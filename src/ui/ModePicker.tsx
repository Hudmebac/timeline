import { GAME_MODES, GAME_MODE_ORDER } from '../game/balance';
import { useGame } from './hooks';

export function ModePicker({ hint }: { hint?: string }) {
  const game = useGame();
  const mode = GAME_MODES[game.selectedMode];

  return (
    <div className="mode-picker">
      <div className="mode-head">
        <span className="kicker">GAME MODE</span>
        <span className="mode-current">{mode.name.toUpperCase()}</span>
      </div>
      <div className="mode-row" role="group" aria-label="Game mode">
        {GAME_MODE_ORDER.map((id) => {
          const m = GAME_MODES[id];
          const active = game.selectedMode === id;
          return (
            <button
              key={id}
              className={`mode-btn ${active ? 'active' : ''}`}
              aria-pressed={active}
              title={m.description}
              onClick={() => game.setMode(id)}
            >
              {m.name.toUpperCase()}
            </button>
          );
        })}
      </div>
      <p className="mode-desc">{mode.description}{hint ? ` ${hint}` : ''}</p>
    </div>
  );
}
