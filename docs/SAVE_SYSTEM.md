# Save System

- Save key: `helios.timelines.save`
- Settings key: `helios.timelines.settings`
- Schema version: **4** (includes `mode`; older version-4 saves without `mode` load as Normal)

## Behaviour

- `writeSave(state)` stores `{ version, savedAt, state }` in local storage.
- Saves are written on create/action, speed change, manual save, leaving the game, hiding the tab, every 12 s while playing, and when a new run starts.
- `loadFromStorage()` reads and validates the save.
- `migrateAndValidate(raw)` returns `{ ok, state? , error? }`.

## Validation and repair

- Saves from version < 4 are rejected with: `This save is from an older, more complex version of the game. Start a new run.`
- Saves from a newer version are rejected with a readable version message.
- Invalid JSON, missing state, invalid CE/time/stability, missing branches and more than 500 timelines are rejected.
- Unknown or missing mode values become `normal`.
- Unknown branch types are dropped; duplicate IDs are dropped.
- Values are clamped: CE ≥0, stability 0..100, growth strain 0..100, era 0..2, speed 1..4, anomaly severity 0..3, upgrade levels 0..3, branch stability 0..100.
- Missing fields receive safe defaults. Stats and log entries are repaired.
- The main menu checks save validity: invalid old saves show "Begin a new run". Pressing PLAY starts a new run and shows a warning toast with the rejection reason.
- A collapsed run is not autosaved; Game Over offers New Run or Main Menu.
