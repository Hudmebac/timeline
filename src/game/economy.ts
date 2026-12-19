import { BALANCE, BRANCH_TYPES, GAME_MODES, UPGRADES } from './balance';
import type {
  Branch,
  BranchStats,
  BranchTypeId,
  EconomySummary,
  GameState,
  GameModeId,
  LoadInfo,
  TreeStatus,
  UpgradeId,
} from './types';

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/** Base load of a timeline type, with outcome load and the mode's Epoch load factor. */
export function getTypeLoad(typeId: BranchTypeId, loadMult = 1, modeId: GameModeId = 'normal'): number {
  const type = BRANCH_TYPES[typeId];
  const mode = GAME_MODES[modeId] ?? GAME_MODES.normal;
  const modeFactor = typeId === 'epoch' ? mode.epochLoadMult : 1;
  return type.load * loadMult * modeFactor;
}

export function getBranchLoad(branch: Branch, modeId: GameModeId = 'normal'): number {
  const base = getTypeLoad(branch.typeId, branch.loadMult, modeId) * (1 + 0.06 * branch.upgrades.amplify);
  return Math.max(0.1, base * (branch.contained ? BALANCE.containmentLoadFactor : 1));
}

export function getLoadInfo(state: GameState): LoadInfo {
  const mode = GAME_MODES[state.mode] ?? GAME_MODES.normal;
  const capacity = mode.capacity ?? BALANCE.baseCapacity;
  const primeLoad = BALANCE.prime.load;
  const branchesLoad = state.branches.reduce((sum, b) => sum + getBranchLoad(b, state.mode), 0);
  const totalLoad = primeLoad + branchesLoad;
  const ratio = totalLoad / capacity;
  let level: LoadInfo['level'] = 'optimal';
  let label = 'Optimal';
  let efficiency = 1;
  let color = '#43e0c0';
  if (ratio > 1) {
    level = 'breach';
    label = 'Breach';
    efficiency = BALANCE.loadEfficiencyBreach;
    color = '#ff4d4d';
  } else if (ratio > BALANCE.loadBandStrained) {
    level = 'strained';
    label = 'Strained';
    efficiency = BALANCE.loadEfficiencyStrained;
    color = '#ff9b4a';
  } else if (ratio > BALANCE.loadBandHigh) {
    level = 'high';
    label = 'High';
    efficiency = BALANCE.loadEfficiencyHigh;
    color = '#f6c453';
  }
  return {
    totalLoad,
    capacity,
    ratio,
    percent: Math.round(ratio * 100),
    level,
    label,
    efficiency,
    color,
    primeLoad,
    branchesLoad,
  };
}

export function getCreateCost(state: GameState, typeId: BranchTypeId): number {
  const type = BRANCH_TYPES[typeId];
  const sameType = state.branches.filter((b) => b.typeId === typeId).length;
  const mode = GAME_MODES[state.mode] ?? GAME_MODES.normal;
  return Math.max(1, Math.round(type.cost * (1 + BALANCE.repeatCostFactor * sameType) * mode.costMult));
}

export function getUpgradeCost(typeId: BranchTypeId, upgradeId: UpgradeId, currentLevel: number, modeId: GameModeId = 'normal'): number {
  const type = BRANCH_TYPES[typeId];
  const def = UPGRADES[upgradeId];
  const mode = GAME_MODES[modeId] ?? GAME_MODES.normal;
  return Math.max(1, Math.round(type.cost * def.costBase * Math.pow(def.costGrowth, currentLevel) * mode.costMult));
}

/**
 * Continuum Tree: rooted branches strengthen the Prime timeline.
 * Fast growth adds strain, which weakens the tree and destabilises young branches.
 */
export function getTreeStatus(state: GameState): TreeStatus {
  let rooted = 0;
  let mature = 0;
  let young = 0;
  for (const b of state.branches) {
    if (state.time - b.createdAt >= BALANCE.treeRootingSeconds) {
      rooted += 1;
      mature += 1;
    } else {
      rooted += BALANCE.treeYoungWeight;
      young += 1;
    }
  }
  const vigorIncomeBonus = Math.min(BALANCE.treeVigorIncomeCap, rooted * BALANCE.treeVigorIncomeBonus);
  const vigorStabilityBonus = Math.min(BALANCE.treeVigorStabilityCap, rooted * BALANCE.treeVigorStabilityBonus);
  const riskReduction = Math.min(BALANCE.treeVigorRiskReductionCap, rooted * BALANCE.treeVigorRiskReduction);

  const strain = clamp(state.growthStrain ?? 0, 0, 100);
  const strainMitigation = Math.min(BALANCE.growthStrainMaxMitigation, rooted * BALANCE.growthStrainRootMitigation);
  const effectiveStrain = strain * (1 - strainMitigation);
  const strainRatio = effectiveStrain / 100;
  const primeIncomePenalty = BALANCE.growthStrainIncomePenalty * strainRatio;
  const stabilityPenalty = BALANCE.growthStrainStabilityPenalty * strainRatio;
  const riskIncrease = BALANCE.growthStrainRiskIncrease * strainRatio;
  const anomalyRiskMult = Math.max(0.2, (1 - riskReduction) * (1 + riskIncrease));
  const status: TreeStatus['status'] =
    strainRatio >= BALANCE.growthStrainOverextendedAt
      ? 'overextended'
      : strainRatio >= BALANCE.growthStrainStrainedAt
        ? 'strained'
        : strainRatio >= 0.25
          ? 'growing'
          : 'stable';
  const label =
    status === 'overextended' ? 'OVEREXTENDED' : status === 'strained' ? 'STRAINED' : status === 'growing' ? 'GROWING' : 'STABLE';
  return {
    branches: state.branches.length,
    rooted,
    mature,
    young,
    vigorIncomeBonus,
    vigorStabilityBonus,
    riskReduction,
    primeIncomeMult: Math.max(0.05, (1 + vigorIncomeBonus) * (1 - primeIncomePenalty)),
    strain,
    strainMitigation,
    effectiveStrain,
    strainRatio,
    primeIncomePenalty,
    stabilityPenalty,
    riskIncrease,
    anomalyRiskMult,
    status,
    label,
  };
}

export function getBranchStats(state: GameState, branch: Branch, loadInfo: LoadInfo = getLoadInfo(state)): BranchStats {
  const type = BRANCH_TYPES[branch.typeId];
  const tree = getTreeStatus(state);
  const age = Math.max(0, state.time - branch.createdAt);
  const boosted = state.time < branch.boostUntil;
  const up = branch.upgrades;
  const mode = GAME_MODES[state.mode] ?? GAME_MODES.normal;
  const baseIncome = type.baseIncome * branch.incomeMult * mode.incomeMult;
  const anomalyFactor = branch.contained ? 0 : Math.max(0, 1 - BALANCE.anomalyIncomePenalty * branch.anomalySeverity);
  const grossIncome = branch.contained
    ? 0
    : baseIncome * (1 + 0.25 * up.amplify) * (boosted ? BALANCE.terminateBoostIncomeMult : 1) *
      (clamp(branch.stability, 0, 100) / 100) * loadInfo.efficiency * anomalyFactor;
  const maintenance = type.maintenance + 0.15 * up.reinforce;
  const netIncome = grossIncome - maintenance;

  let stabilityEq =
    type.baseStability +
    branch.stabilityMod +
    up.reinforce * 8 -
    up.amplify * 2 -
    branch.anomalySeverity * BALANCE.anomalyEqPenalty +
    (clamp(state.stability, 0, 100) - 75) * BALANCE.globalStabilityCoupling -
    Math.max(0, loadInfo.ratio - BALANCE.loadBandHigh) * 35;
  if (branch.contained) stabilityEq = Math.max(stabilityEq, BALANCE.containmentRecoveryEq);
  stabilityEq = clamp(stabilityEq, 2, 100);

  let anomalyRisk = 0;
  if (!branch.contained) {
    let loadRisk = 1 + Math.max(0, loadInfo.ratio - BALANCE.loadBandHigh) * BALANCE.anomalyRiskLoadFactor;
    if (loadInfo.ratio > 1) loadRisk *= 3;
    const lowStabilityRisk = 1 + Math.max(0, 100 - state.stability) / BALANCE.anomalyRiskLowStabilityDivisor;
    anomalyRisk = Math.max(
      0.00002,
      type.anomalyRisk * branch.riskMult * (1 + 0.15 * up.amplify) * mode.anomalyRiskMult * tree.anomalyRiskMult * loadRisk * lowStabilityRisk,
    );
  }

  return {
    id: branch.id,
    baseIncome,
    grossIncome,
    maintenance,
    netIncome,
    load: getBranchLoad(branch, state.mode),
    stability: clamp(branch.stability, 0, 100),
    stabilityEq,
    anomalyRisk,
    efficiency: branch.contained ? 0 : (clamp(branch.stability, 0, 100) / 100) * loadInfo.efficiency * anomalyFactor,
    age,
    boosted,
  };
}

export function getGlobalStabilityTarget(state: GameState, loadInfo: LoadInfo, branchStats: BranchStats[]): number {
  const active = branchStats.filter((s) => !state.branches.find((b) => b.id === s.id)?.contained);
  const loadPressure = Math.max(0, loadInfo.ratio - BALANCE.loadBandHigh) * BALANCE.loadPressureOverOptimal;
  const countPressure = Math.max(0, active.length - BALANCE.branchCountPressureFrom) * BALANCE.branchCountPressure;
  let lowStabilityPressure = 0;
  let anomalyPressure = 0;
  for (const s of active) {
    if (s.stability < BALANCE.lowBranchStabilityThreshold) {
      lowStabilityPressure += (BALANCE.lowBranchStabilityThreshold - s.stability) * BALANCE.lowBranchStabilityPressure;
    }
    const b = state.branches.find((x) => x.id === s.id);
    if (b?.anomalySeverity) anomalyPressure += BALANCE.anomalyPressurePerSeverity * b.anomalySeverity;
  }
  const tree = getTreeStatus(state);
  const target =
    100 - loadPressure - countPressure - lowStabilityPressure - anomalyPressure + tree.vigorStabilityBonus - tree.stabilityPenalty;
  return clamp(target, 0, 100);
}

export function getEconomySummary(state: GameState): EconomySummary {
  const loadInfo = getLoadInfo(state);
  const tree = getTreeStatus(state);
  const branchStats = state.branches.map((b) => getBranchStats(state, b, loadInfo));
  let branchGross = 0;
  let branchMaintenance = 0;
  let branchNet = 0;
  let anomalyCount = 0;
  let anomalyPressure = 0;
  let activeBranches = 0;
  for (let i = 0; i < state.branches.length; i += 1) {
    const b = state.branches[i];
    const s = branchStats[i];
    branchGross += s.grossIncome;
    branchMaintenance += s.maintenance;
    branchNet += s.netIncome;
    if (!b.contained) activeBranches += 1;
    if (b.anomalySeverity > 0) {
      anomalyCount += 1;
      if (!b.contained) anomalyPressure += BALANCE.anomalyPressurePerSeverity * b.anomalySeverity;
    }
  }
  const primeStabilityFactor = 0.35 + 0.65 * clamp(state.stability / 100, 0, 1);
  const mode = GAME_MODES[state.mode] ?? GAME_MODES.normal;
  const primeIncome = BALANCE.prime.baseIncome * loadInfo.efficiency * primeStabilityFactor * tree.primeIncomeMult * mode.incomeMult;
  const stabilityTarget = getGlobalStabilityTarget(state, loadInfo, branchStats);
  return {
    tree,
    primeIncome,
    branchGross,
    branchMaintenance,
    branchNet,
    netPerSecond: primeIncome + branchNet,
    load: loadInfo,
    totalStability: state.stability,
    stabilityTarget,
    branchStats,
    anomalyCount,
    anomalyPressure,
    activeBranches,
  };
}

export function formatCE(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (abs >= 10_000) return `${(value / 1_000).toFixed(1)}K`;
  if (abs >= 100) return value.toFixed(0);
  if (abs >= 10) return value.toFixed(0);
  return value.toFixed(1);
}

export function formatRate(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1000) return `${(value / 1000).toFixed(2)}K/s`;
  if (abs >= 10) return `${value.toFixed(1)}/s`;
  return `${value.toFixed(2)}/s`;
}
