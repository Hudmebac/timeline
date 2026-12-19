import { BALANCE, BRANCH_TYPES, ERA_BY_ID, ERAS, GAME_MODES, UPGRADES } from './balance';
import { clamp, getBranchLoad, getBranchStats, getCreateCost, getEconomySummary, getLoadInfo, getTreeStatus, getTypeLoad, getUpgradeCost } from './economy';
import { EVENT_BY_ID, HISTORY_EVENTS, OUTCOME_BY_ID } from './history';
import type {
  ActionOutcome,
  Branch,
  BranchTypeId,
  DivergenceOutcome,
  GameModeId,
  GameState,
  LogKind,
  TimelineEvent,
  UpgradeId,
} from './types';

export const PRIME_X_RADIUS = 1200;

function clampNum(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

// ── Deterministic PRNG ───────────────────────────────────────────────────────

export function rand(state: GameState): number {
  state.rng = (state.rng + 0x6d2b79f5) | 0;
  let t = state.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function pushLog(state: GameState, text: string, kind: LogKind = 'system', toast = false): void {
  state.history.push({ id: state.nextLogId++, t: state.time, text, kind, toast });
  if (state.history.length > BALANCE.logLimit) state.history.splice(0, state.history.length - BALANCE.logLimit);
}

// ── State creation ───────────────────────────────────────────────────────────

export function createInitialState(seed?: number, modeId: GameModeId = 'normal'): GameState {
  const s = ((seed ?? Math.floor(Math.random() * 0xffffffff)) >>> 0) || 1;
  const mode = GAME_MODES[modeId] ?? GAME_MODES.normal;
  const state: GameState = {
    version: BALANCE.saveVersion,
    mode: mode.id,
    seed: s,
    rng: s,
    time: 0,
    speed: 1,
    paused: false,
    ce: mode.startingCE,
    lifetimeCE: 0,
    stability: mode.startingStability,
    growthStrain: 0,
    strainWarned: 0,
    branches: [],
    nextBranchNumber: 1,
    era: 0,
    history: [],
    nextLogId: 1,
    stats: { branchesCreated: 0, branchesLost: 0, anomaliesResolved: 0, stabiliseActions: 0, totalTime: 0 },
    collapseTimer: 0,
    collapseWarned: false,
    collapsed: false,
  };
  pushLog(
    state,
    `Continuum online — ${mode.name} mode. Create a divergence from a milestone, watch stability and load, and do not grow faster than the tree can root.`,
    'system',
  );
  return state;
}

// ── Branch creation ──────────────────────────────────────────────────────────

function actionBlockedReason(state: GameState): string | null {
  if (state.collapsed) return 'The Continuum has collapsed. Start a new run.';
  return null;
}

export function uniqueBranchName(state: GameState, base: string, skipId?: string): string {
  const names = new Set(state.branches.filter((b) => b.id !== skipId).map((b) => b.name));
  if (!names.has(base)) return base;
  let n = 2;
  while (names.has(`${base} ${n}`)) n += 1;
  return `${base} ${n}`;
}

function addBranchInternal(state: GameState, event: TimelineEvent, outcome: DivergenceOutcome): Branch {
  const type = BRANCH_TYPES[outcome.branchType];
  const originX = (event.position * 2 - 1) * PRIME_X_RADIUS;
  const atOrigin = state.branches.filter((b) => b.originEventId === event.id);
  const top = atOrigin.filter((b) => b.side === 1).length;
  const bottom = atOrigin.filter((b) => b.side === -1).length;
  const side: 1 | -1 = top <= bottom ? 1 : -1;
  const lane = atOrigin.filter((b) => b.side === side).length;
  const jitter = rand(state) * 18 - 9;
  const endX = clampNum(originX + 85 + lane * 46 + type.tier * 10 + jitter, -2200, 2150);
  const endY = clampNum(side * (120 + lane * 52 + type.tier * 14), -950, 950);
  const branch: Branch = {
    id: `tl-${state.nextBranchNumber}`,
    name: uniqueBranchName(state, outcome.title),
    originEventId: event.id,
    outcomeId: outcome.id,
    typeId: outcome.branchType,
    createdAt: state.time,
    stability: clampNum(type.baseStability + (outcome.stabilityMod ?? 0), 5, 100),
    contained: false,
    anomalySeverity: 0,
    nextAnomalyGrowthAt: 0,
    upgrades: { amplify: 0, reinforce: 0 },
    incomeMult: outcome.incomeMult ?? 1,
    loadMult: outcome.loadMult ?? 1,
    stabilityMod: outcome.stabilityMod ?? 0,
    riskMult: outcome.riskMult ?? 1,
    side,
    lane,
    endX,
    endY,
    lastStabiliseAt: -999,
    stabiliseHeat: 0,
    boostUntil: 0,
  };
  state.nextBranchNumber += 1;
  state.branches.push(branch);
  state.stats.branchesCreated += 1;
  // Rapid growth adds strain and weakens the new timeline. Mode scales the strain.
  const strainAdd = BALANCE.growthStrainPerBranch * (GAME_MODES[state.mode] ?? GAME_MODES.normal).strainMult;
  state.growthStrain = clampNum(state.growthStrain + strainAdd, 0, 100);
  const tree = getTreeStatus(state);
  branch.stability = clampNum(branch.stability - BALANCE.growthStrainCreationStability * tree.strainRatio, 1, 100);
  return branch;
}

export function getOutcomeBlockReason(state: GameState, eventId: string, outcomeId: string): string | null {
  const blocked = actionBlockedReason(state);
  if (blocked) return blocked;
  const event = EVENT_BY_ID[eventId];
  const outcome = OUTCOME_BY_ID[outcomeId];
  if (!event || !outcome) return 'Unknown divergence.';
  const type = BRANCH_TYPES[outcome.branchType];
  if (state.era < type.minEra) {
    const era = ERA_BY_ID[type.minEra];
    return `Requires ${era.name} (${era.lifetimeThreshold} lifetime CE).`;
  }
  const cost = getCreateCost(state, outcome.branchType);
  if (state.ce < cost) return `Requires ${cost} CE.`;
  const load = getLoadInfo(state);
  const projected = load.totalLoad + getTypeLoad(outcome.branchType, outcome.loadMult ?? 1, state.mode);
  if (projected > load.capacity + 1e-6) {
    return `Capacity exceeded (${Math.ceil(projected)} / ${load.capacity}). Terminate a timeline first.`;
  }
  return null;
}

export function createBranch(state: GameState, eventId: string, outcomeId: string): ActionOutcome {
  const reason = getOutcomeBlockReason(state, eventId, outcomeId);
  if (reason) return { ok: false, message: reason };
  const event = EVENT_BY_ID[eventId];
  const outcome = OUTCOME_BY_ID[outcomeId];
  const type = BRANCH_TYPES[outcome.branchType];
  const cost = getCreateCost(state, outcome.branchType);
  state.ce -= cost;
  const branch = addBranchInternal(state, event, outcome);
  pushLog(
    state,
    `Divergence created: ${branch.name} (${type.short}) from ${event.title}. Cost ${cost} CE, load +${getBranchLoad(branch, state.mode).toFixed(1)}.`,
    'event',
    true,
  );
  return { ok: true, message: `${branch.name} created.` };
}

// ── Stabilise ────────────────────────────────────────────────────────────────

export function getStabiliseHeat(state: GameState, branch: Branch): number {
  const stored = clamp(branch.stabiliseHeat ?? 0, 0, BALANCE.stabiliseMaxHeat);
  const elapsed = Math.max(0, state.time - branch.lastStabiliseAt);
  return clamp(stored - elapsed * BALANCE.stabiliseHeatDecayPerSecond, 0, BALANCE.stabiliseMaxHeat);
}

export function getStabiliseRestore(state: GameState, branch: Branch): number {
  const heat = getStabiliseHeat(state, branch);
  return Math.max(4, Math.round(BALANCE.stabiliseRestore / (1 + BALANCE.stabiliseHeatRestorePenalty * heat)));
}

export function getStabiliseCost(branch: Branch, stateTime?: number): number {
  const type = BRANCH_TYPES[branch.typeId];
  const heat =
    stateTime === undefined
      ? clamp(branch.stabiliseHeat ?? 0, 0, BALANCE.stabiliseMaxHeat)
      : clamp(
          (branch.stabiliseHeat ?? 0) - Math.max(0, stateTime - branch.lastStabiliseAt) * BALANCE.stabiliseHeatDecayPerSecond,
          0,
          BALANCE.stabiliseMaxHeat,
        );
  const base =
    BALANCE.stabiliseBaseCost + BALANCE.stabilisePerTier * type.tier + BALANCE.stabilisePerSeverity * branch.anomalySeverity;
  return Math.max(1, Math.round(base * (1 + BALANCE.stabiliseHeatCostPenalty * heat)));
}

export function getStabiliseBlockReason(state: GameState, branchId: string): string | null {
  const blocked = actionBlockedReason(state);
  if (blocked) return blocked;
  const branch = state.branches.find((b) => b.id === branchId);
  if (!branch) return 'Timeline not found.';
  const cost = getStabiliseCost(branch, state.time);
  if (state.ce < cost) return `Requires ${cost} CE.`;
  return null;
}

export function stabiliseBranch(state: GameState, branchId: string): ActionOutcome {
  const reason = getStabiliseBlockReason(state, branchId);
  if (reason) return { ok: false, message: reason };
  const branch = state.branches.find((b) => b.id === branchId)!;
  const heat = getStabiliseHeat(state, branch);
  const cost = getStabiliseCost(branch, state.time);
  const gain = getStabiliseRestore(state, branch);
  state.ce -= cost;
  branch.stabiliseHeat = Math.min(BALANCE.stabiliseMaxHeat, heat + BALANCE.stabiliseHeatGain);
  branch.lastStabiliseAt = state.time;
  const before = branch.stability;
  branch.stability = clampNum(branch.stability + gain, 0, 100);
  state.stats.stabiliseActions += 1;
  let text = `Stabilised ${branch.name} (−${cost} CE, stability ${Math.round(before)}% → ${Math.round(branch.stability)}%).`;
  if (gain < BALANCE.stabiliseRestore) text += ` Repeated use: +${gain}% instead of +${BALANCE.stabiliseRestore}%.`;
  if (branch.anomalySeverity > 0) {
    branch.anomalySeverity -= 1;
    if (branch.anomalySeverity <= 0) {
      branch.anomalySeverity = 0;
      state.stats.anomaliesResolved += 1;
      text += ' Anomaly cleared.';
    } else {
      text += ` Anomaly severity is now ${branch.anomalySeverity}.`;
    }
  }
  pushLog(state, text, 'success', true);
  return { ok: true, message: text };
}

// ── Upgrades ─────────────────────────────────────────────────────────────────

export function getUpgradeBlockReason(state: GameState, branchId: string, upgradeId: UpgradeId): string | null {
  const blocked = actionBlockedReason(state);
  if (blocked) return blocked;
  const branch = state.branches.find((b) => b.id === branchId);
  if (!branch) return 'Timeline not found.';
  const def = UPGRADES[upgradeId];
  if (branch.upgrades[upgradeId] >= def.maxLevel) return 'Maximum level reached.';
  const cost = getUpgradeCost(branch.typeId, upgradeId, branch.upgrades[upgradeId], state.mode);
  if (state.ce < cost) return `Requires ${cost} CE.`;
  if (upgradeId === 'amplify') {
    const load = getLoadInfo(state);
    const current = getBranchLoad(branch, state.mode);
    const after = getBranchLoad({ ...branch, upgrades: { ...branch.upgrades, amplify: branch.upgrades.amplify + 1 } }, state.mode);
    if (load.totalLoad - current + after > load.capacity + 1e-6) return 'Not enough Capacity for the extra load.';
  }
  return null;
}

export function buyUpgrade(state: GameState, branchId: string, upgradeId: UpgradeId): ActionOutcome {
  const reason = getUpgradeBlockReason(state, branchId, upgradeId);
  if (reason) return { ok: false, message: reason };
  const branch = state.branches.find((b) => b.id === branchId)!;
  const def = UPGRADES[upgradeId];
  const cost = getUpgradeCost(branch.typeId, upgradeId, branch.upgrades[upgradeId], state.mode);
  state.ce -= cost;
  branch.upgrades[upgradeId] += 1;
  const text = `${def.name} installed on ${branch.name} (level ${branch.upgrades[upgradeId]}, −${cost} CE).`;
  pushLog(state, text, 'economy', true);
  return { ok: true, message: text };
}

// ── Containment ──────────────────────────────────────────────────────────────

export function getContainmentBlockReason(state: GameState, branchId: string): string | null {
  const blocked = actionBlockedReason(state);
  if (blocked) return blocked;
  const branch = state.branches.find((b) => b.id === branchId);
  if (!branch) return 'Timeline not found.';
  if (branch.contained && branch.stability < BALANCE.containmentReleaseStability) {
    return `Release requires stability ${BALANCE.containmentReleaseStability}% (now ${Math.round(branch.stability)}%).`;
  }
  return null;
}

export function toggleContainment(state: GameState, branchId: string): ActionOutcome {
  const reason = getContainmentBlockReason(state, branchId);
  if (reason) return { ok: false, message: reason };
  const branch = state.branches.find((b) => b.id === branchId)!;
  branch.contained = !branch.contained;
  const text = branch.contained
    ? `${branch.name} isolated. No income, load ×${BALANCE.containmentLoadFactor}, anomaly paused, stability recovers to ≥${BALANCE.containmentRecoveryEq}%.`
    : `${branch.name} released from isolation.`;
  pushLog(state, text, 'system', true);
  return { ok: true, message: text };
}

// ── Termination ──────────────────────────────────────────────────────────────

export function getTerminateSalvage(branch: Branch): number {
  return Math.round(BRANCH_TYPES[branch.typeId].cost * BALANCE.pruneSalvageFactor);
}

/** Related timelines share the same origin event or branch type. */
export function getTerminationBoostTargets(state: GameState, branchId: string): Branch[] {
  const branch = state.branches.find((b) => b.id === branchId);
  if (!branch) return [];
  return state.branches.filter(
    (b) => b.id !== branch.id && (b.originEventId === branch.originEventId || b.typeId === branch.typeId),
  );
}

function removeBranchInternal(state: GameState, branchId: string): void {
  const idx = state.branches.findIndex((b) => b.id === branchId);
  if (idx >= 0) state.branches.splice(idx, 1);
}

export function terminateBranch(state: GameState, branchId: string): ActionOutcome {
  const blocked = actionBlockedReason(state);
  if (blocked) return { ok: false, message: blocked };
  const branch = state.branches.find((b) => b.id === branchId);
  if (!branch) return { ok: false, message: 'Timeline not found.' };
  const salvage = getTerminateSalvage(branch);
  const related = getTerminationBoostTargets(state, branchId);
  removeBranchInternal(state, branchId);
  state.ce += salvage;
  state.lifetimeCE += salvage;
  const strainBefore = state.growthStrain;
  state.growthStrain = Math.max(0, state.growthStrain - BALANCE.growthStrainPruneRelief);
  state.stability = clampNum(state.stability + 1, 0, 100);
  for (const target of related) {
    target.stability = clampNum(target.stability + BALANCE.terminateBoostStability, 0, 100);
    target.boostUntil = Math.max(target.boostUntil, state.time + BALANCE.terminateBoostDuration);
  }
  const pct = Math.round((BALANCE.terminateBoostIncomeMult - 1) * 100);
  const boostText =
    related.length > 0
      ? ` Related timelines boosted: ${related.length} (+${BALANCE.terminateBoostStability}% stability and +${pct}% income for ${BALANCE.terminateBoostDuration}s).`
      : ' No related timelines remained.';
  const pruneText = strainBefore > 0 ? ` Pruning relieved ${Math.round(strainBefore - state.growthStrain)}% growth strain.` : '';
  const text = `Timeline terminated: ${branch.name}. Salvage +${salvage} CE.${boostText}${pruneText}`;
  pushLog(state, text, 'warning', true);
  return { ok: true, message: text };
}

// ── Simulation tick ──────────────────────────────────────────────────────────

export function setSimulationSpeed(state: GameState, speed: number): void {
  state.speed = clampNum(Math.round(speed), 1, BALANCE.maxSpeed);
}

export function togglePauseSimulation(state: GameState): void {
  if (state.collapsed) return;
  state.paused = !state.paused;
}

function updateGrowthStrainWarnings(state: GameState): void {
  const tree = getTreeStatus(state);
  if (tree.strainRatio < 0.35) {
    if (state.strainWarned > 0) {
      state.strainWarned = 0;
      pushLog(state, 'Growth strain eased. The tree is settling.', 'success');
    }
    return;
  }
  if (tree.strainRatio >= BALANCE.growthStrainOverextendedAt && state.strainWarned < 2) {
    state.strainWarned = 2;
    pushLog(
      state,
      `GROWTH BREAKDOWN — strain ${Math.round(tree.effectiveStrain)}%. Young timelines are destabilising, anomaly risk +${Math.round(tree.riskIncrease * 100)}%, Prime income −${Math.round(tree.primeIncomePenalty * 100)}%. Stop expanding.`,
      'danger',
      true,
    );
  } else if (tree.strainRatio >= BALANCE.growthStrainStrainedAt && state.strainWarned < 1) {
    state.strainWarned = 1;
    pushLog(
      state,
      `OVEREXTENSION — strain ${Math.round(tree.effectiveStrain)}%. Young timelines lose stability and anomaly risk rises. Wait for strain to fade.`,
      'warning',
      true,
    );
  }
}

function updateEra(state: GameState): void {
  let next = state.era;
  for (const era of ERAS) {
    if (era.id > state.era && state.lifetimeCE >= era.lifetimeThreshold) next = era.id;
  }
  if (next > state.era) {
    state.era = next;
    const era = ERA_BY_ID[next];
    pushLog(state, `NEW ERA — ${era.name}: ${era.description}`, 'success', true);
  }
}

function updateGlobalStability(state: GameState, dt: number): void {
  const summary = getEconomySummary(state);
  const target = summary.stabilityTarget;
  if (state.stability < target) state.stability = Math.min(target, state.stability + BALANCE.globalStabilityRate * dt);
  else if (state.stability > target) state.stability = Math.max(target, state.stability - BALANCE.globalStabilityRate * 0.85 * dt);
  state.stability = clampNum(state.stability, 0, 100);
}

function updateCollapse(state: GameState, dt: number): void {
  if (state.collapsed) return;
  if (state.stability <= 0.5) {
    if (!state.collapseWarned) {
      state.collapseWarned = true;
      pushLog(
        state,
        `TOTAL CONVERGENCE IMMINENT — Restore stability above ${BALANCE.convergenceRecoverThreshold}% within ${BALANCE.convergenceCountdown}s or the Continuum collapses.`,
        'danger',
        true,
      );
    }
    state.collapseTimer += dt;
    if (state.collapseTimer >= BALANCE.convergenceCountdown) {
      state.collapsed = true;
      state.paused = true;
      state.collapseTimer = BALANCE.convergenceCountdown;
      pushLog(state, 'TOTAL CONVERGENCE — The Continuum has collapsed.', 'danger', true);
    }
  } else if (state.stability >= BALANCE.convergenceRecoverThreshold) {
    if (state.collapseWarned) {
      pushLog(state, 'Convergence countdown cancelled. Stability restored.', 'success', true);
    }
    state.collapseWarned = false;
    state.collapseTimer = 0;
  } else if (state.collapseTimer > 0) {
    state.collapseTimer = Math.max(0, state.collapseTimer - dt * 2);
  }
}

export function tick(state: GameState, dt: number = BALANCE.fixedDt): void {
  if (state.collapsed || state.paused || !(dt > 0)) return;
  dt = Math.min(dt, 1);
  state.time += dt;
  state.stats.totalTime += dt;

  // Growth strain fades and warnings update.
  state.growthStrain = Math.max(0, state.growthStrain - BALANCE.growthStrainDecayPerSecond * dt);
  updateGrowthStrainWarnings(state);

  // Income.
  const summary = getEconomySummary(state);
  const income = summary.netPerSecond * dt;
  if (income >= 0) {
    state.ce += income;
    state.lifetimeCE += income;
  } else {
    state.ce = Math.max(0, state.ce + income);
  }
  updateEra(state);

  // Branches.
  const loadInfo = getLoadInfo(state);
  const tree = getTreeStatus(state);
  const ids = state.branches.map((b) => b.id);
  for (const id of ids) {
    const branch = state.branches.find((b) => b.id === id);
    if (!branch) continue;
    const stats = getBranchStats(state, branch, loadInfo);
    if (branch.stability < stats.stabilityEq) {
      branch.stability = Math.min(stats.stabilityEq, branch.stability + BALANCE.branchStabilityRate * dt);
    } else if (branch.stability > stats.stabilityEq) {
      branch.stability = Math.max(stats.stabilityEq, branch.stability - BALANCE.branchStabilityRate * dt);
    }
    // Overextension destabilises young, unrooted timelines.
    if (!branch.contained && tree.strainRatio > 0 && state.time - branch.createdAt < BALANCE.treeRootingSeconds) {
      branch.stability -= BALANCE.growthStrainYoungDrain * tree.strainRatio * dt;
    }
    branch.stability = clampNum(branch.stability, 0, 100);

    if (branch.stability <= 0) {
      const type = BRANCH_TYPES[branch.typeId];
      removeBranchInternal(state, branch.id);
      state.stats.branchesLost += 1;
      state.growthStrain = Math.max(0, state.growthStrain - BALANCE.growthStrainPruneRelief);
      state.stability = clampNum(state.stability - 8, 0, 100);
      pushLog(state, `TIMELINE COLLAPSED — ${branch.name} (${type.name}) was lost to instability. Continuum stability −8%.`, 'danger', true);
      continue;
    }
    if (branch.contained) continue;

    if (branch.anomalySeverity > 0) {
      if (branch.anomalySeverity < 3 && state.time >= branch.nextAnomalyGrowthAt) {
        branch.anomalySeverity += 1;
        branch.nextAnomalyGrowthAt = state.time + BALANCE.anomalyGrowthInterval;
        branch.stability = clampNum(branch.stability - 3, 0, 100);
        pushLog(state, `Anomaly in ${branch.name} worsened to severity ${branch.anomalySeverity}. Stabilise or isolate it.`, 'warning', true);
      }
    } else {
      const chance = stats.anomalyRisk * dt;
      if (rand(state) < chance) {
        branch.anomalySeverity = 1;
        branch.nextAnomalyGrowthAt = state.time + BALANCE.anomalyGrowthInterval;
        branch.stability = clampNum(branch.stability - BALANCE.anomalyInitialStabilityDrop, 0, 100);
        pushLog(state, `Anomaly formed in ${branch.name} (severity 1). Stabilise or isolate it.`, 'danger', true);
      }
    }
  }

  updateGlobalStability(state, dt);
  updateCollapse(state, dt);
}

export function runSteps(state: GameState, steps: number, dt: number = BALANCE.fixedDt): void {
  for (let i = 0; i < steps; i += 1) {
    if (state.collapsed) break;
    tick(state, dt);
  }
}

export function getNextAnomalyBranch(state: GameState): Branch | null {
  const list = state.branches
    .filter((b) => b.anomalySeverity > 0)
    .sort((a, b) => b.anomalySeverity - a.anomalySeverity || a.stability - b.stability || a.id.localeCompare(b.id));
  return list[0] ?? null;
}

export { ERA_BY_ID, HISTORY_EVENTS };
