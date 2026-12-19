/** HELIOS:TIMELINES — simplified game types. */

export type EraId = 0 | 1 | 2;
export type BranchTypeId = 'minor' | 'major' | 'epoch';
export type UpgradeId = 'amplify' | 'reinforce';
export type GameModeId = 'simple' | 'basic' | 'normal' | 'hard' | 'complex';

export interface GameModeDef {
  id: GameModeId;
  name: string;
  description: string;
  startingCE: number;
  startingStability: number;
  incomeMult: number;
  costMult: number;
  anomalyRiskMult: number;
  strainMult: number;
  capacity: number;
  epochLoadMult: number;
}
export type LogKind = 'system' | 'economy' | 'warning' | 'danger' | 'success' | 'event';

export interface EraDef {
  id: EraId;
  name: string;
  short: string;
  lifetimeThreshold: number;
  description: string;
  color: string;
}

export interface BranchTypeDef {
  id: BranchTypeId;
  name: string;
  short: string;
  description: string;
  color: string;
  baseIncome: number;
  load: number;
  cost: number;
  baseStability: number;
  maintenance: number;
  anomalyRisk: number; // per second
  tier: number;
  minEra: EraId;
}

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  short: string;
  description: string;
  effect: string;
  maxLevel: number;
  costBase: number;
  costGrowth: number;
}

export interface DivergenceOutcome {
  id: string;
  title: string;
  description: string;
  branchType: BranchTypeId;
  incomeMult?: number;
  loadMult?: number;
  stabilityMod?: number;
  riskMult?: number;
}

export interface TimelineEvent {
  id: string;
  title: string;
  dateLabel: string;
  era: EraId;
  position: number; // 0..1 along the Prime line
  description: string;
  outcomes: DivergenceOutcome[];
}

export interface LogEntry {
  id: number;
  t: number;
  text: string;
  kind: LogKind;
  toast: boolean;
}

export interface Branch {
  id: string;
  name: string;
  originEventId: string;
  outcomeId: string;
  typeId: BranchTypeId;
  createdAt: number;
  stability: number;
  contained: boolean;
  anomalySeverity: number; // 0 = clear, 1..3
  nextAnomalyGrowthAt: number;
  upgrades: Record<UpgradeId, number>;
  incomeMult: number;
  loadMult: number;
  stabilityMod: number;
  riskMult: number;
  side: 1 | -1;
  lane: number;
  endX: number;
  endY: number;
  lastStabiliseAt: number;
  stabiliseHeat: number;
  boostUntil: number;
}

export interface GameStats {
  branchesCreated: number;
  branchesLost: number;
  anomaliesResolved: number;
  stabiliseActions: number;
  totalTime: number;
}

export interface GameState {
  version: number;
  mode: GameModeId;
  seed: number;
  rng: number;
  time: number;
  speed: number;
  paused: boolean;
  ce: number;
  lifetimeCE: number;
  stability: number;
  growthStrain: number;
  strainWarned: number;
  branches: Branch[];
  nextBranchNumber: number;
  era: EraId;
  history: LogEntry[];
  nextLogId: number;
  stats: GameStats;
  collapseTimer: number;
  collapseWarned: boolean;
  collapsed: boolean;
}

export interface LoadInfo {
  totalLoad: number;
  capacity: number;
  ratio: number;
  percent: number;
  level: 'optimal' | 'high' | 'strained' | 'breach';
  label: string;
  efficiency: number;
  color: string;
  primeLoad: number;
  branchesLoad: number;
}

export interface TreeStatus {
  branches: number;
  rooted: number;
  mature: number;
  young: number;
  vigorIncomeBonus: number;
  vigorStabilityBonus: number;
  riskReduction: number;
  primeIncomeMult: number;
  strain: number;
  strainMitigation: number;
  effectiveStrain: number;
  strainRatio: number;
  primeIncomePenalty: number;
  stabilityPenalty: number;
  riskIncrease: number;
  anomalyRiskMult: number;
  status: 'stable' | 'growing' | 'strained' | 'overextended';
  label: string;
}

export interface BranchStats {
  id: string;
  baseIncome: number;
  grossIncome: number;
  maintenance: number;
  netIncome: number;
  load: number;
  stability: number;
  stabilityEq: number;
  anomalyRisk: number;
  efficiency: number;
  age: number;
  boosted: boolean;
}

export interface EconomySummary {
  tree: TreeStatus;
  primeIncome: number;
  branchGross: number;
  branchMaintenance: number;
  branchNet: number;
  netPerSecond: number;
  load: LoadInfo;
  totalStability: number;
  stabilityTarget: number;
  branchStats: BranchStats[];
  anomalyCount: number;
  anomalyPressure: number;
  activeBranches: number;
}

export interface ActionOutcome {
  ok: boolean;
  message: string;
}
