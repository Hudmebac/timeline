# Testing

## Automated

`npm run typecheck` — TypeScript check passes.

`npm test` — 31 tests pass across 6 files:

- `src/game/data.test.ts` (3): unique event/outcome IDs, 12 events with 2 outcomes, valid branch-type and upgrade data, five game modes with strictly ordered start, capacity, income, cost, risk, strain and Epoch load values.
- `src/game/economy.test.ts` (6): initial load and bands, tree vigor/strain formulas, create/upgrade costs (including mode cost multipliers), branch income/load/risk under strain and breach, formatting, rooting bonuses.
- `src/game/engine.test.ts` (12): initial state, era/CE/capacity gating, income, stabilise fatigue, upgrades and max level, isolation/release, termination salvage/boost/strain relief, tree warnings/drain/fade, mode presets (including mode capacity), era advance, pause/speed, collapse countdown.
- `src/game/save.test.ts` (5): version-4 round-trip (with mode), rejection of old version, rejection of corrupt/invalid/newer saves, clamping/default repair (missing mode becomes Normal), storage write/read/clear.
- `src/game/modes.test.ts` (3): scripted 180-second runs in all five modes over three seeds; no collapse for an active player, and each harder mode gives less lifetime CE, a later Age of Empires and more anomalies. A Complex Epoch timeline (The Mirror Intelligence) sits at High load with room for one Minor timeline, and its steady net income beats a 3-timeline amplified setup by more than 12%.
- `src/audio/music.test.ts` (2): generative music helpers (eight-chord D minor progression, chord-tone and harmony bell phrases).

`npm run build` — passes. Production bundle: JS 275.1 kB (gzip 84.9 kB), CSS 105.3 kB (gzip 19.9 kB).

## Browser checks

Checked in the local browser preview against the dev server:

- Main menu shows "Begin a new run" when an old version-3 save is present; PLAY starts a fresh run.
- Main menu shows five mode buttons (SIMPLE, BASIC, NORMAL, HARD, COMPLEX). Selecting SIMPLE and pressing PLAY starts a run at 220 CE, 100% stability, 145 capacity and 26 CE Minor cost. Selecting COMPLEX and pressing NEW RUN starts a run at 90 CE, 80% stability, 100 capacity, 47 CE Minor cost and 1.39/s Minor income estimate; the top bar shows "COMPLEX".
- Pause menu shows the mode picker with the current mode active. Picking HARD there leaves the running SIMPLE run unchanged; "Start a new run" then starts a HARD run at 115 CE, 85% stability, 108 capacity and 40 CE Minor cost.
- Game Over screen shows the mode picker with the current mode active. Picking COMPLEX and pressing "New run" starts a fresh COMPLEX run at 90 CE, 80% stability, 100 capacity, unpaused and not collapsed.
- Main menu NEW RUN opens the "Replace current run?" dialog with the saved run summary and a mode picker. Cancel keeps the save unchanged. Picking SIMPLE changes the button to "Start new Simple run" and starts a SIMPLE run.
- Pause menu "Start a new run" opens the same dialog. Cancel returns to the pause menu and keeps the run. Picking HARD and confirming starts an unpaused HARD run at 115 CE and 108 capacity.
- CREATE tab cards show "1193 CE to Age of Empires" with lifetime progress, and "10% · Optimal · 15 / 145 units · income ×1.00".
- Short Normal run (at ×4 speed): filled capacity to 13 timelines, reached Age of Empires then Age of Horizons, ignored anomalies and collapsed naturally to the Game Over screen (284 s). A second Normal run was started from the Game Over screen.
- Short Hard run (at ×4 speed): filled 11 timelines to 103/108 load, ignored anomalies and collapsed naturally (199 s). Engine steps were run on the saved Hard run to stage the amber and red alert states for screenshots.
- Complex Age of Horizons check: a Complex run at Age of Horizons (era 2, 3 timelines, 83/100 load) shows EPOCH outcome rows with "LOAD 56.0" (The Solar Age 58.8) and 1013 CE. Terminating the three timelines and creating The Mirror Intelligence through the UI logs "load +56.0", leaves "71% 71/100" load (High, income ×0.90), +26.3/s at 84% stability and 9,563 CE. With the Epoch in place, Create enables a Minor timeline (The Printing Revolution) and blocks a second Epoch ("Capacity exceeded (127 / 100)").
- Complex Age of Horizons stretch (by hand on the saved Epoch run; clock advanced with the engine tick because the hidden preview tab freezes timers): solo The Mirror Intelligence at 71% load earned 27.6 CE/s. Amplify Lv1/Lv2/Lv3 (608/1094/1968 CE) raised average income to 35.0/s, 49.7/s and 44.7/s at 74/78/81% load. Reinforce Lv1/Lv2/Lv3 (506/911/1640 CE) raised equilibrium stability to 74/82/90 and average income to 46.1/s, 53.5/s and 56.1/s; 4 anomalies in 90 s cost 141 CE (3 within 10 s showed fatigue at 35–38 CE). Adding a Minor at Amplify 3 pushed load to 89% Strained (income ×0.72, Epoch risk 171.5 → 259.2%/min, net 46.4 → 37.4/s); Terminate restored 81% High. Both upgrades showed "Max level" at 3/3.
- Alert bar sits in flow under the top bar: amber "STABILITY LOW · 27%" at 1280 px is 44 px tall with FIX on the right; red "TOTAL CONVERGENCE IN 18s" is 49 px tall at 900 px; at 720 px it is 82 px tall with FIX on a second row. Text fits at all three widths. Toasts move below the bar while it shows, and the paused ribbon is hidden while it shows (the canvas paused chip stays).
- CREATE cards: side by side at 1280 px (143 px each), single column at 900 px (262 px) and 720 px (242 px). All labels and values fit.
- At 720 px the Inspector is an overlay drawer (300 px) that starts closed with an "Inspector" chip; FIX opens it on the weakest timeline with its recommended STABILISE action; the chevron closes it again. At 1280 px a fresh run shows the Inspector normally.
- How To Play screen opens and returns to the menu (5 steps, 6 control hints).
- Game screen loads with CREATE and OVERVIEW tabs, canvas timeline, Inspector and event log.
- Creating a timeline updates CE, load, timeline count, Inspector and log. Locked era outcomes are disabled with a readable reason.
- Stabilise, Amplify, Reinforce, Isolate, Release and Terminate (through the confirm dialog, including related-timeline preview) all work and log.
- Overview shows tree vigor, growth strain, multipliers and timeline rows.
- Settings modal opens with the Music style choices (Full / Soft) and three volume sliders; the style choice survives a reload; pause menu pauses/resumes and shows all actions; Save shows "Simulation saved."
- After reload, the menu shows "Continue your saved Continuum" and PLAY restores the 2 timelines and CE.
- Browser console showed no errors from the app; Vite/React development messages only.

- Audio engine check in the browser: after unlock the AudioContext ran at 48 kHz, the first chord was scheduled within 2 s, and a tension change plus the anomaly, danger, create and UI sounds played with no console errors. Switching to Soft fades the melody bus, noise bed and tension drone to zero and stops bell and pulse scheduling; switching back to Full restores them. The graph uses one oscillator per pad tone, no convolution reverb or compressor, and requests the larger "playback" buffer. Listening for crackle on a real phone was not checked.
- Mobile layout at 390 × 844 (browser viewport, not a real touch device): the timeline fills the width with the Controls and Inspector chips side by side at the top left, a 56 px top bar with CE and controls only, compact camera buttons and the collapsed event log. Controls and Inspector are 300 px overlay drawers that open one at a time; tapping the dimmed strip closes the drawer. Selecting a branch while Controls is open does not open the Inspector; with Controls closed it opens the Inspector. Only the newest toast shows, at the top of the timeline (374 px wide), and toasts are hidden while a crisis bar or a drawer shows.

Not checked: long multi-hour sessions, every keyboard shortcut, low-quality rendering mode, true mobile/touch devices and widths below 390 px.
