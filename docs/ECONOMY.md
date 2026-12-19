# Economy and Formulas

All tunable numbers are in `src/game/balance.ts`. Formulas are in `src/game/economy.ts` and `src/game/engine.ts`.

## Game modes

Each mode is a preset of eight multipliers/values (`GAME_MODES` in `balance.ts`):

| Mode | Start CE | Start stability | Capacity | Income | Costs | Anomaly risk | Strain | Epoch load |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Simple | 220 | 100 | 145 | ×1.35 | ×0.75 | ×0.30 | ×0.50 | ×1.00 |
| Basic | 190 | 95 | 130 | ×1.15 | ×0.90 | ×0.65 | ×0.75 | ×1.00 |
| Normal | 150 | 90 | 120 | ×1.00 | ×1.00 | ×1.00 | ×1.00 | ×1.00 |
| Hard | 115 | 85 | 108 | ×0.85 | ×1.15 | ×1.50 | ×1.25 | ×1.00 |
| Complex | 90 | 80 | 100 | ×0.70 | ×1.35 | ×2.40 | ×1.60 | ×0.70 |

Mode income multiplies Prime and branch income. Mode costs multiply create and upgrade costs. Mode anomaly risk multiplies branch anomaly risk. Mode strain multiplies the strain added by a new branch. Mode capacity sets the Continuum Capacity. Mode Epoch load multiplies the load of Epoch timelines only (Complex ×0.70: 80 → 56); it does not change the capacity check, which still uses total load.

## Creation

- Cost: `round(type.cost × (1 + 0.08 × existing branches of same type) × mode.costMult)`.
- Base costs: Minor 35, Major 150, Epoch 750.
- A creation is blocked by era, CE or if projected total load exceeds mode capacity (Normal 120).
- Creating adds `18 × mode.strainMult` growth strain and lowers the new branch's start stability by `8 × strainRatio` (effective strain fraction).

## Load

- Total load = `15` (Prime) + sum of branch loads.
- Branch load = `type.load × outcome.loadMult × (mode.epochLoadMult for Epoch timelines only) × (1 + 0.06 × amplifyLevel)`, ×`0.25` when isolated (minimum 0.1).
- Bands: ratio >1.0 breach ×0.45; >0.85 strained ×0.72; >0.65 high ×0.9; else optimal ×1.

## Income

- Branch base income: `type.baseIncome × outcome.incomeMult × mode.incomeMult`.
- Gross income: `base × (1 + 0.25 × amplify) × (1.18 if boosted) × (stability/100) × loadEfficiency × anomalyFactor`.
- Anomaly factor: `max(0, 1 − 0.15 × anomalySeverity)`.
- Isolated branches have 0 gross income.
- Maintenance: `type.maintenance + 0.15 × reinforceLevel`.
- Net income: `gross − maintenance`.
- Prime income: `6 × loadEfficiency × (0.35 + 0.65 × globalStability/100) × tree.primeIncomeMult × mode.incomeMult`.
- Net per second = Prime income + sum of branch net income. Positive income adds to CE and lifetime CE.

## Stability

- Branch equilibrium:
  `baseStability + outcome.stabilityMod + 8×reinforce − 2×amplify − 12×anomalySeverity + (globalStability − 75)×0.1 − max(0, loadRatio − 0.65)×35`.
  Isolated branches: equilibrium is at least 95. Clamped to 2..100.
- Branch stability moves toward equilibrium at 0.8/s.
- Global target:
  `100 − max(0, loadRatio − 0.65)×60 − max(0, activeBranches − 6)×0.8 − sum((55 − stability)×0.2 for active branches below 55) − sum(2.5×severity for active anomalies) + tree.vigorStabilityBonus − tree.stabilityPenalty`, clamped 0..100.
- Global stability moves toward the target at 1.2/s (down at 1.02/s).
- A branch at 0 stability is removed: global stability −8, strain −12, log entry.

## Anomalies

- Risk per second: `type.anomalyRisk × outcome.riskMult × (1 + 0.15×amplify) × mode.anomalyRiskMult × tree.anomalyRiskMult × loadRisk × lowStabilityRisk`.
- `loadRisk = 1 + max(0, loadRatio − 0.65)×4`, and ×3 if ratio > 1.
- `lowStabilityRisk = 1 + max(0, 100 − globalStability)/80`.
- Minimum risk `0.00002/s`. Isolated timelines have zero risk.
- Base risks: Minor 0.002, Major 0.003, Epoch 0.004 per second. Mode risk ranges from ×0.30 (Simple) to ×2.40 (Complex).
- Anomaly adds `-15%` gross income and `-12` equilibrium per severity; initial drop on forming is 6 stability. It grows by 1 severity every 18 s up to 3.

## Stabilise

- Cost: `round((8 + 6×tier + 8×anomalySeverity) × (1 + 0.25×heat))`, minimum 1.
- Restore: `max(4, round(22 / (1 + 0.35×heat)))`.
- Heat gain 1 per use, decay 0.15/s, capped at 5.
- Clears one anomaly severity. Anomaly cleared count rises when severity reaches 0.
- Works on any timeline if CE is sufficient.

## Upgrades

- Cost: `round(type.cost × costBase × 1.8^currentLevel × mode.costMult)`.
- Amplify: costBase 0.6; max 3; +25% income, +6% load and +15% anomaly risk per level.
- Reinforce: costBase 0.5; max 3; +8 equilibrium stability and +0.15 maintenance/s per level.
- Amplify is blocked if the extra load would exceed capacity.

## Isolation

- Load ×0.25; no income; anomaly paused; equilibrium at least 95.
- Release blocked while stability < 50%.

## Termination

- Salvage: `round(type.cost × 0.15)` CE, added to CE and lifetime CE.
- Related timelines (same origin event or same type): +8 stability and +18% income for 25 s.
- Growth strain −12; global stability +1.

## Continuum Tree

- A branch is rooted after 20 s. Vigor = rooted branches + 0.3 × young branches.
- Vigor bonuses (capped): Prime income +5% per vigor (cap +50%), stability target +0.5 per vigor (cap +6), anomaly risk −2.5% per vigor (cap −30%).
- Strain: `+18 × mode.strainMult` per new branch (Simple 9.0 to Complex 28.8), decay 2.4/s, clamped 0..100.
- Mitigation = `min(0.5, vigor × 0.035)`. Effective strain = `strain × (1 − mitigation)`.
- Penalties at `strainRatio = effectiveStrain/100`: Prime income `−30% × ratio`, stability target `−10 × ratio`, anomaly risk `+100% × ratio`.
- Anomaly risk multiplier = `max(0.2, (1 − riskReduction) × (1 + riskIncrease))`.
- Status: growing at ≥25%, strained at ≥60%, overextended at ≥85%.
- Young, unrooted timelines lose `1.5 × strainRatio` stability/s while strain exists.

## Collapse

- Global stability ≤0.5% starts a 30 s countdown; ≥10% cancels it. On completion `collapsed = true` and the run ends.

## Formatting

- CE: `<10` one decimal, 10–9,999 integer, 10,000+ `K`, 1,000,000+ `M`.
- Rates: `<10` two decimals/s, `<1000` one decimal/s, 1000+ `K/s`.
