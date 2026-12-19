import type { BranchTypeDef, BranchTypeId, EraDef, GameModeDef, GameModeId, UpgradeDef, UpgradeId } from './types';

/**
 * Simplified balance sheet. All tunable numbers live here.
 */
export const BALANCE = {
  saveVersion: 4,
  fixedDt: 0.1,
  maxSpeed: 4,
  maxOfflineCatchup: 20,
  logLimit: 40,

  startingCE: 150,
  startingStability: 90,
  baseCapacity: 120,
  prime: {
    baseIncome: 6,
    load: 15,
  },

  // Load bands: optimal / high / strained / breach.
  loadBandHigh: 0.65,
  loadBandStrained: 0.85,
  loadEfficiencyHigh: 0.9,
  loadEfficiencyStrained: 0.72,
  loadEfficiencyBreach: 0.45,

  // Branch costs rise with each existing branch of the same type.
  repeatCostFactor: 0.08,
  pruneSalvageFactor: 0.15,

  // Stabilise: works on any timeline; quick repeated use adds fatigue.
  stabiliseBaseCost: 8,
  stabilisePerTier: 6,
  stabilisePerSeverity: 8,
  stabiliseRestore: 22,
  stabiliseHeatDecayPerSecond: 0.15,
  stabiliseHeatGain: 1,
  stabiliseHeatRestorePenalty: 0.35,
  stabiliseHeatCostPenalty: 0.25,
  stabiliseMaxHeat: 5,

  // Branch dynamics.
  branchStabilityRate: 0.8,
  globalStabilityRate: 1.2,
  globalStabilityCoupling: 0.1,
  loadPressureOverOptimal: 60,
  branchCountPressureFrom: 6,
  branchCountPressure: 0.8,
  lowBranchStabilityThreshold: 55,
  lowBranchStabilityPressure: 0.2,
  anomalyPressurePerSeverity: 2.5,
  anomalyIncomePenalty: 0.15,
  anomalyEqPenalty: 12,
  anomalyInitialStabilityDrop: 6,
  anomalyGrowthInterval: 18,
  anomalyRiskLoadFactor: 4,
  anomalyRiskLowStabilityDivisor: 80,

  // Containment.
  containmentLoadFactor: 0.25,
  containmentReleaseStability: 50,
  containmentRecoveryEq: 95,

  // Collapse.
  convergenceCountdown: 30,
  convergenceRecoverThreshold: 10,

  // Continuum Tree: rooted branches strengthen the Prime timeline; fast growth adds strain.
  treeRootingSeconds: 20,
  treeYoungWeight: 0.3,
  treeVigorIncomeBonus: 0.05, // +5% Prime income per rooted branch
  treeVigorIncomeCap: 0.5,
  treeVigorStabilityBonus: 0.5, // +0.5 global stability target per rooted branch
  treeVigorStabilityCap: 6,
  treeVigorRiskReduction: 0.025, // −2.5% anomaly risk per rooted branch
  treeVigorRiskReductionCap: 0.3,
  growthStrainPerBranch: 18,
  growthStrainDecayPerSecond: 2.4,
  growthStrainRootMitigation: 0.035,
  growthStrainMaxMitigation: 0.5,
  growthStrainIncomePenalty: 0.3,
  growthStrainStabilityPenalty: 10,
  growthStrainRiskIncrease: 1.0,
  growthStrainYoungDrain: 1.5,
  growthStrainCreationStability: 8,
  growthStrainPruneRelief: 12,
  growthStrainStrainedAt: 0.6,
  growthStrainOverextendedAt: 0.85,

  // Termination resonance boost for related timelines.
  terminateBoostIncomeMult: 1.18,
  terminateBoostStability: 8,
  terminateBoostDuration: 25,
} as const;

export const GAME_MODES: Record<GameModeId, GameModeDef> = {
  simple: {
    id: 'simple',
    name: 'Simple',
    description: 'Relaxed run. Rich start, wide capacity, cheap timelines, rare anomalies and mild growth strain.',
    startingCE: 220,
    startingStability: 100,
    incomeMult: 1.35,
    costMult: 0.75,
    anomalyRiskMult: 0.3,
    strainMult: 0.5,
    capacity: 145,
    epochLoadMult: 1,
  },
  basic: {
    id: 'basic',
    name: 'Basic',
    description: 'Comfortable run. Good supplies, extra capacity and forgiving costs, risk and strain.',
    startingCE: 190,
    startingStability: 95,
    incomeMult: 1.15,
    costMult: 0.9,
    anomalyRiskMult: 0.65,
    strainMult: 0.75,
    capacity: 130,
    epochLoadMult: 1,
  },
  normal: {
    id: 'normal',
    name: 'Normal',
    description: 'The standard balance. Every value is at its baseline.',
    startingCE: 150,
    startingStability: 90,
    incomeMult: 1,
    costMult: 1,
    anomalyRiskMult: 1,
    strainMult: 1,
    capacity: 120,
    epochLoadMult: 1,
  },
  hard: {
    id: 'hard',
    name: 'Hard',
    description: 'Tight run. Less capacity, thinner supplies, lower income, higher costs, frequent anomalies and fast strain.',
    startingCE: 115,
    startingStability: 85,
    incomeMult: 0.85,
    costMult: 1.15,
    anomalyRiskMult: 1.5,
    strainMult: 1.25,
    capacity: 108,
    epochLoadMult: 1,
  },
  complex: {
    id: 'complex',
    name: 'Complex',
    description: 'Severe run. Small capacity, low income, high costs, constant anomalies and heavy growth strain. Epoch timelines use less load.',
    startingCE: 90,
    startingStability: 80,
    incomeMult: 0.7,
    costMult: 1.35,
    anomalyRiskMult: 2.4,
    strainMult: 1.6,
    capacity: 100,
    epochLoadMult: 0.7,
  },
};

export const GAME_MODE_ORDER: GameModeId[] = ['simple', 'basic', 'normal', 'hard', 'complex'];

export const ERAS: EraDef[] = [
  {
    id: 0,
    name: 'Age of Fragments',
    short: 'FRAGMENTS',
    lifetimeThreshold: 0,
    description: 'Small divergences. Learn to grow without overextending the tree.',
    color: '#5ce1e6',
  },
  {
    id: 1,
    name: 'Age of Empires',
    short: 'EMPIRES',
    lifetimeThreshold: 1200,
    description: 'Major divergences unlock. Bigger timelines bring more income and more risk.',
    color: '#f6c453',
  },
  {
    id: 2,
    name: 'Age of Horizons',
    short: 'HORIZONS',
    lifetimeThreshold: 12000,
    description: 'Epoch timelines unlock. Few timelines can hold their weight.',
    color: '#b58cff',
  },
];

export const ERA_BY_ID: Record<number, EraDef> = Object.fromEntries(ERAS.map((e) => [e.id, e]));

export const BRANCH_TYPES: Record<BranchTypeId, BranchTypeDef> = {
  minor: {
    id: 'minor',
    name: 'Minor Divergence',
    short: 'MINOR',
    description: 'A small difference. Cheap, light and quick to stabilise.',
    color: '#5ce1e6',
    baseIncome: 2,
    load: 8,
    cost: 35,
    baseStability: 90,
    maintenance: 0,
    anomalyRisk: 0.002,
    tier: 1,
    minEra: 0,
  },
  major: {
    id: 'major',
    name: 'Major Divergence',
    short: 'MAJOR',
    description: 'A different history for a whole nation or technology. Strong income, real cost.',
    color: '#f6c453',
    baseIncome: 10,
    load: 26,
    cost: 150,
    baseStability: 84,
    maintenance: 0.6,
    anomalyRisk: 0.003,
    tier: 2,
    minEra: 1,
  },
  epoch: {
    id: 'epoch',
    name: 'Epoch Divergence',
    short: 'EPOCH',
    description: 'A civilisation-changing path. Huge output, heavy load and fragile stability.',
    color: '#b58cff',
    baseIncome: 45,
    load: 80,
    cost: 750,
    baseStability: 76,
    maintenance: 3,
    anomalyRisk: 0.004,
    tier: 3,
    minEra: 2,
  },
};

export const BRANCH_TYPE_ORDER: BranchTypeId[] = ['minor', 'major', 'epoch'];

export const UPGRADES: Record<UpgradeId, UpgradeDef> = {
  amplify: {
    id: 'amplify',
    name: 'Amplify',
    short: 'AMPLIFY',
    description: 'Draw more energy from this timeline. It adds load and risk.',
    effect: '+25% income · +6% load · +15% anomaly risk',
    maxLevel: 3,
    costBase: 0.6,
    costGrowth: 1.8,
  },
  reinforce: {
    id: 'reinforce',
    name: 'Reinforce',
    short: 'REINFORCE',
    description: 'Steady this timeline. Higher equilibrium stability, small maintenance cost.',
    effect: '+8 stability equilibrium · +0.15 maintenance',
    maxLevel: 3,
    costBase: 0.5,
    costGrowth: 1.8,
  },
};

export const UPGRADE_ORDER: UpgradeId[] = ['amplify', 'reinforce'];
