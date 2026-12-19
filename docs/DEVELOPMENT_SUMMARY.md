# Development Summary — Simplification

The game was reduced from a large multi-system management game to a small core loop.

## Removed

- Research tree, automation modules, Prophecy Archive, lore/archive unlock system, decision events.
- Achievements, scenarios/challenges, modes, prestige and doctrines.
- Butterfly effect, merge/consolidate, sub-branches, Auto-Optimise, Harmonic Surge, Repair, tutorial lessons.
- Extra branch classes (six reduced to three), extra upgrade paths (six reduced to two), multi-stage anomaly types (reduced to one severity scale).
- Old modules and panels (`achievements.ts`, `decisions.ts`, `lore.ts`, `prophecies.ts`, `research.ts`, `scenarios.ts`, `tutorial.ts`, Research/Automation/Prophecy/Archive/Upgrades panels, LoreScreen).
- Old test suite replaced with focused tests for the simplified rules.

## Added after simplification

- Five game modes (Simple, Basic, Normal, Hard, Complex) as difficulty presets for starting CE/stability, capacity, income, costs, anomaly risk, growth strain and Epoch load. Complex multiplies Epoch load by 0.70 so one Epoch timeline fits at High load and out-earns a 3-timeline amplified setup. The mode picker appears on the main menu, pause menu and Game Over screen; saves store the mode and older version-4 saves load as Normal.

## Kept / rewritten

- Pure deterministic engine (`types`, `balance`, `history`, `economy`, `engine`) with fixed 0.1 s stepping and seeded PRNG.
- Continuum Tree vigor/strain, stabilisation fatigue and termination resonance boost.
- Canvas timeline renderer rewritten smaller; pan/zoom/click select/focus only.
- Simplified controller and UI: menu, How To Play, game screen, CREATE and OVERVIEW tabs, Inspector, compact event log, modals, toasts.
- Settings and generative ambient audio unchanged.
- Save schema bumped to version 4; old saves rejected with a readable message.
- Docs rewritten to match the simplified game.

## Files

- Game logic: `src/game/{types,balance,history,economy,engine,save,settings}.ts`
- Controller: `src/state/GameController.ts`
- Rendering: `src/render/{TimelineRenderer,MenuScene}.ts`
- UI: `src/ui/*` and `src/ui/panels/{CreatePanel,OverviewPanel}.tsx`
- Styles: `src/styles/index.css` + `src/styles/simplified.css`

## Known limitations

- Old CSS for removed panels remains in `index.css` as unused rules.
- HISTORY_EVENTS contains short descriptions without source URLs (unlike the previous database).
- Browser checks were made in the local preview at 1280×800; mobile layout was not checked.
