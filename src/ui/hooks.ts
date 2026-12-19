import { useSyncExternalStore } from 'react';
import { game } from '../state/GameController';

/** Subscribe a React component to controller changes. Reads `game.state` directly. */
export function useGame() {
  useSyncExternalStore(game.subscribe, game.getVersion, game.getVersion);
  return game;
}
