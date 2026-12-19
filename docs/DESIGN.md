# Design — HELIOS:TIMELINES (simplified)

## Core loop

1. Create a timeline from a historical milestone.
2. Earn CE; manage Continuum Load and stability.
3. Stabilise anomalies, isolate or terminate weak timelines.
4. Upgrade strong timelines with Amplify or Reinforce.
5. Let branches root to build tree vigor, while avoiding growth strain.
6. Reach new eras or lose the Continuum when stability reaches zero.

## Game modes

Modes set the difficulty of a run. They are selected on the main menu, in the pause menu and on the Game Over screen. A saved run keeps its mode.

| Mode | Start CE | Start stability | Capacity | Income | Costs | Anomaly risk | Growth strain | Epoch load |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Simple | 220 | 100% | 145 | ×1.35 | ×0.75 | ×0.30 | ×0.50 | ×1.00 |
| Basic | 190 | 95% | 130 | ×1.15 | ×0.90 | ×0.65 | ×0.75 | ×1.00 |
| Normal | 150 | 90% | 120 | ×1.00 | ×1.00 | ×1.00 | ×1.00 | ×1.00 |
| Hard | 115 | 85% | 108 | ×0.85 | ×1.15 | ×1.50 | ×1.25 | ×1.00 |
| Complex | 90 | 80% | 100 | ×0.70 | ×1.35 | ×2.40 | ×1.60 | ×0.70 |

## Eras

| Era | Unlock | Unlocks |
| --- | --- | --- |
| Age of Fragments | Start | Minor timelines |
| Age of Empires | 1,200 lifetime CE | Major timelines |
| Age of Horizons | 12,000 lifetime CE | Epoch timelines |

## Timeline types

| Type | Cost | Load | Base income | Base stability | Maintenance | Min era |
| --- | --- | --- | --- | --- | --- | --- |
| Minor | 35 | 8 | 2/s | 90% | 0/s | 0 |
| Major | 150 | 26 | 10/s | 84% | 0.6/s | 1 |
| Epoch | 750 | 80 | 45/s | 76% | 3/s | 2 |

Each event offers two outcomes with small modifiers to income, load, stability or risk.

On Complex, Epoch timeline load is multiplied by 0.70 (80 → 56). One Epoch then sits at 71% load (High) with headroom for one Minor timeline or upgrades, so the Age of Horizons unlock beats the best pre-Epoch setup.

## Systems

- **Capacity** — set by the mode (Simple 145, Basic 130, Normal 120, Hard 108, Complex 100). The Prime line uses 15. Epoch timelines use the mode's Epoch load factor (Complex 0.70; all other modes 1.00). A new timeline is blocked if its load would exceed capacity.
- **Load efficiency** — optimal up to 65%, ×0.9 above 65%, ×0.72 above 85%, ×0.45 above 100% (Breach).
- **Stability** — global target is 100 minus pressure from high load, too many active timelines (above 6), low-stability timelines, anomalies, plus tree bonuses/penalties. Global stability moves toward the target. Branch stability moves toward its own equilibrium.
- **Anomalies** — one severity (0–3). Each level lowers income by 15% and equilibrium by 12, and adds global stability pressure. Anomalies worsen every 18 s until severity 3.
- **Stabilise** — always available if CE is sufficient. Restores stability and removes one anomaly severity. Repeated quick use adds heat (fatigue): cost rises, restore falls; heat fades at 0.15/s.
- **Upgrades** — Amplify (max 3) and Reinforce (max 3).
- **Isolate / Release** — isolated timelines earn nothing, use 25% load, pause anomalies, recover stability to at least 95% equilibrium. Release requires stability of 50% or more.
- **Terminate** — removes a timeline for salvage, boosts related timelines (same milestone or type), lowers growth strain by 12 and raises global stability by 1.
- **Continuum Tree** — branches root after 20 s. Rooted branches add Prime income, stability target and anomaly-risk reduction. Each new branch adds 18 growth strain, which decays at 2.4/s and is partly absorbed by rooted branches. Strain levels: growing (≥25%), strained (≥60%), overextended (≥85%).
- **Collapse** — at stability ≤0.5% a 30 s countdown starts. Stability ≥10% cancels it. At 0 s the run ends.

## Interface

- **Main menu** — animated canvas scene, mode picker, PLAY GAME (continue valid save or start new), NEW RUN when a save exists (with a confirmation dialog before it replaces the saved run), HOW TO PLAY, audio toggle, settings.
- **How To Play** — five steps and controls.
- **Game screen** — top bar (era and mode, CE, stability, load, timelines, tree, speed, save/settings/menu), alert bar under the top bar for low stability/collapse with a FIX button, left panel (CREATE with next-era and load cards, and OVERVIEW), canvas timeline, right Inspector (an overlay drawer on windows 760 px wide or less), compact event log, modal dialogs (pause menu with mode picker, new-run confirm with mode picker, settings, terminate confirm, game over with mode picker).
- **Keyboard** — Space pause, 1–4 speed, A next anomaly, R reset camera, Esc clear selection, / pause menu.

## Removed systems

Research, automation, prophecies, lore unlocks, archive, decision events, achievements, scenarios/challenges, prestige/doctrines, Butterfly effect, merge/consolidate, sub-branches, Auto-Optimise, Harmonic Surge, Repair, tutorial lessons and multi-mode new game were removed. Their code, panels and old tests are gone.
