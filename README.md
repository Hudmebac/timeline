# HELIOS:TIMELINES

> **Every Possibility Has a Price.**

HELIOS:TIMELINES is a small browser management game. You operate the Helios Directorate, open alternate timelines from historical milestones, earn Chronal Energy (CE), and keep the Prime Continuum stable. Grow too fast and the Continuum Tree strains and collapses.

The game is intentionally simple: three eras, three timeline types, two upgrades, one anomaly system and one core loop. Five game modes (Simple, Basic, Normal, Hard, Complex) set the difficulty.

## Quick start

Requirements: Node.js 20 LTS or newer, npm, and a current desktop browser.

```bash
npm install
npm run dev
```

Open **http://127.0.0.1:5173/**. The dev server binds to `127.0.0.1` only.

| Script | What it does |
| --- | --- |
| `npm run dev` | Start the Vite dev server on `127.0.0.1` |
| `npm run build` | Type-check (`tsc -b`) and build the static production bundle in `dist/` |
| `npm run preview` | Serve the production build on `127.0.0.1` |
| `npm run typecheck` | TypeScript check only |
| `npm test` | Run the Vitest suite once (31 tests: data 3, economy 6, engine 12, save 5, modes 3, music 2) |
| `npm run test:watch` | Run Vitest in watch mode |

No accounts, API keys or external services are needed. Saves and settings use browser local storage.

## Game modes

Pick a mode on the main menu, in the pause menu or on the Game Over screen. Modes change starting CE and stability, capacity, income, costs, anomaly risk, growth strain and Epoch load.

| Mode | Start CE | Start stability | Capacity | Income | Costs | Anomaly risk | Growth strain | Epoch load |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Simple | 220 | 100% | 145 | ×1.35 | ×0.75 | ×0.30 | ×0.50 | ×1.00 |
| Basic | 190 | 95% | 130 | ×1.15 | ×0.90 | ×0.65 | ×0.75 | ×1.00 |
| Normal | 150 | 90% | 120 | ×1.00 | ×1.00 | ×1.00 | ×1.00 | ×1.00 |
| Hard | 115 | 85% | 108 | ×0.85 | ×1.15 | ×1.50 | ×1.25 | ×1.00 |
| Complex | 90 | 80% | 100 | ×0.70 | ×1.35 | ×2.40 | ×1.60 | ×0.70 |

## How to play

1. Pick a mode on the main menu and press **PLAY GAME**. If a valid save exists, PLAY continues it; press **NEW RUN** to start the selected mode. A new run replaces the saved run after a confirmation dialog. A new Normal run starts with 150 CE, 90% stability and 120 Capacity. The Prime Continuum uses 15 load and earns 6 CE/s before modifiers.
2. In **CREATE**, pick a milestone and one of its two outcomes. Each timeline has a type: **Minor** (from the start), **Major** (Age of Empires, 1,200 lifetime CE) or **Epoch** (Age of Horizons, 12,000 lifetime CE). The cards at the top of CREATE show progress to the next era and the current Continuum Load.
3. Build tabs: **Amplify** (+25% income, +6% load, +15% anomaly risk) and **Reinforce** (+8 equilibrium stability, +0.15 maintenance/s), up to level 3 each.
4. Watch **Continuum Load**. Above 65% income falls, above 85% it falls more, and above 100% is a Breach. Isolate or terminate a timeline to free load.
5. **Stabilise** works on any timeline. It restores stability and clears one anomaly severity level. Repeated quick use adds fatigue: each pulse costs more and restores less until the fatigue fades.
6. Anomalies lower income and stability and worsen if ignored for 18 seconds (maximum severity 3). Use **Next Anomaly** (`A`) to jump to one, **Stabilise** to clear it, or **Isolate** to pause it.
7. **Terminate** removes a timeline, returns salvage CE, boosts related timelines (+8 stability, +18% income for 25 s), and relieves growth strain.
8. The **Continuum Tree** rewards patience: branches root after 20 s and strengthen Prime. Each new branch adds growth strain; too much strain lowers Prime income, lowers the stability target, raises anomaly risk and drains young timelines. The Overview shows vigor, strain and multipliers.
9. Stability at or below 0.5% starts a 30 s collapse countdown. Recover to 10% or more to cancel it. If the countdown finishes, the run ends. When stability is low or the countdown is active, an alert bar under the top bar shows the current state and a **FIX** button selects the weakest timeline.

Controls: `Space` pause/resume, `1`–`4` speed, `A` next anomaly, `R` return camera to Prime, `Esc` clear selection, `/` pause menu. Drag to pan, scroll to zoom, click a branch or milestone to inspect it.

## What is in the game

- **Canvas timeline** — Prime line, 12 historical milestones, branch paths, anomaly/boost markers, pan/zoom and click selection.
- **Create** — 12 milestones, 24 outcomes, era gating, repeat-cost scaling and capacity checks.
- **Overview** — net income, load, stability, anomalies, Continuum Tree card and timeline list.
- **Inspector** — Prime summary, milestone outcomes, branch stats and actions (Stabilise, Amplify, Reinforce, Isolate/Release, Terminate).
- **Anomalies** — a single severity scale (0–3) per timeline.
- **Continuum Tree** — vigor from rooted branches, growth strain that fades over time.
- **Stabilisation fatigue** — always available, cost rises and restore falls on quick repeats.
- **Termination** — salvage, related-timeline resonance boost and strain relief.
- **Eras** — Age of Fragments, Age of Empires, Age of Horizons.
- **Audio** — generative Web Audio ambient score with a tension layer driven by stability and load, plus procedural effects and interface clicks. A Music style setting offers Full (pads, bells, pulse and ambience) or Soft (slow pads only).
- **Saves** — schema version 4 with validation and clamping. Older saves are rejected with a readable message and a new run starts.
- **Settings** — master mute, music style (Full / Soft), music/effects/interface volume, quality, reduce motion, show FPS.

Detailed rules are in the docs below.

## Project structure

```text
src/
  main.tsx                 React entry
  App.tsx                  Screen routing (menu / how to play / game)
  styles/index.css         Core visual identity and layout
  styles/simplified.css    Styles for the simplified interface
  game/
    types.ts               Data model
    balance.ts             All tunable numbers and eras/type/upgrade tables
    history.ts             12 events, 24 outcomes
    economy.ts             Load, tree, branch stats, summaries, formatting
    engine.ts              Creation, stabilise, upgrades, isolation, termination, tick
    save.ts                Version-4 save validation and storage
    settings.ts            Audio/graphics preferences
    *.test.ts              31 Vitest tests
  render/
    TimelineRenderer.ts    Canvas timeline scene, camera, picking
    MenuScene.ts           Main-menu canvas scene
  state/
    GameController.ts      Bridge between engine, React, canvas, audio, storage
  audio/
    AudioEngine.ts         Procedural Web Audio
    music.ts               Generative chord/scale helpers (tested)
  ui/                      Menu, How To Play, game screen, panels, modals
docs/                      Design, economy, history, saves, testing, summary
```

The simulation does not import React, canvas or audio. React reads state through `useSyncExternalStore` and calls controller methods. Randomness uses a seeded PRNG stored in `GameState`.

## Documentation

| Document | Contents |
| --- | --- |
| [docs/DESIGN.md](docs/DESIGN.md) | Core loop, systems and interface |
| [docs/ECONOMY.md](docs/ECONOMY.md) | Formulas, thresholds, tables and tuning |
| [docs/HISTORICAL_DATABASE.md](docs/HISTORICAL_DATABASE.md) | Milestones and outcomes |
| [docs/SAVE_SYSTEM.md](docs/SAVE_SYSTEM.md) | Save version, validation and storage |
| [docs/TESTING.md](docs/TESTING.md) | Tests, build and browser checks |
| [docs/DEVELOPMENT_SUMMARY.md](docs/DEVELOPMENT_SUMMARY.md) | What changed in the simplification |

All organisations, terms, outcomes and interface content are original to this project. Historical outcomes are fiction.
