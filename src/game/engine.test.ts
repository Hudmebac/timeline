import { describe, expect, it } from 'vitest';
import { BALANCE, BRANCH_TYPES, UPGRADES } from './balance';
import { getBranchStats, getCreateCost, getEconomySummary, getLoadInfo, getUpgradeCost } from './economy';
import {
  buyUpgrade,
  createBranch,
  createInitialState,
  getContainmentBlockReason,
  getNextAnomalyBranch,
  getOutcomeBlockReason,
  getStabiliseCost,
  getStabiliseHeat,
  getStabiliseRestore,
  getTerminateSalvage,
  getUpgradeBlockReason,
  runSteps,
  setSimulationSpeed,
  stabiliseBranch,
  terminateBranch,
  tick,
  toggleContainment,
  togglePauseSimulation,
} from './engine';
import { HISTORY_EVENTS } from './history';
import type { Branch } from './types';

const EV = 'writing';
const MINOR = 'writing__living_archive';

const MAJOR_OUTCOME = HISTORY_EVENTS.flatMap((e) => e.outcomes).find((o) => o.branchType === 'major')!;
const MAJOR_EVENT = HISTORY_EVENTS.find((e) => e.outcomes.some((o) => o.id === MAJOR_OUTCOME.id))!.id;
const EPOCH_OUTCOME = HISTORY_EVENTS.flatMap((e) => e.outcomes).find((o) => o.branchType === 'epoch')!;
const EPOCH_EVENT = HISTORY_EVENTS.find((e) => e.outcomes.some((o) => o.id === EPOCH_OUTCOME.id))!.id;

function withBranch(seed = 5) {
  const state = createInitialState(seed);
  const result = createBranch(state, EV, MINOR);
  expect(result.ok).toBe(true);
  return state;
}

describe('engine: core loop', () => {
  it('creates a clean initial state', () => {
    const state = createInitialState(123);
    expect(state.version).toBe(BALANCE.saveVersion);
    expect(state.mode).toBe('normal');
    expect(state.ce).toBe(BALANCE.startingCE);
    expect(state.stability).toBe(BALANCE.startingStability);
    expect(state.era).toBe(0);
    expect(state.branches).toHaveLength(0);
    expect(state.history).toHaveLength(1);
    expect(state.growthStrain).toBe(0);
    expect(state.collapsed).toBe(false);
  });

  it('gates creation by era, CE and capacity', () => {
    const state = createInitialState(1);
    expect(getOutcomeBlockReason(state, MAJOR_EVENT, MAJOR_OUTCOME.id)).toMatch(/Requires Age of Empires/);
    expect(getOutcomeBlockReason(state, EPOCH_EVENT, EPOCH_OUTCOME.id)).toMatch(/Requires Age of Horizons/);

    state.ce = 0;
    expect(getOutcomeBlockReason(state, EV, MINOR)).toMatch(/Requires 35 CE/);
    expect(createBranch(state, EV, MINOR).ok).toBe(false);

    state.ce = 5000;
    state.era = 2;
    // Fill capacity with minor branches; epoch load is 80, capacity 120 (prime load 18? 15).
    const first = createBranch(state, EPOCH_EVENT, EPOCH_OUTCOME.id);
    expect(first.ok).toBe(true);
    expect(getLoadInfo(state).totalLoad).toBeGreaterThan(15 + 40);
    const second = createBranch(state, EPOCH_EVENT, EPOCH_OUTCOME.id);
    expect(second.ok).toBe(false);
    expect(second.message).toMatch(/Capacity/);

    const duplicate = createBranch(state, EV, MINOR);
    expect(duplicate.ok).toBe(true);
    expect(state.branches[1].name).not.toBe(state.branches[0].name);
  });

  it('earns CE from income and raises lifetime CE', () => {
    const state = withBranch();
    const ceBefore = state.ce;
    const lifetimeBefore = state.lifetimeCE;
    state.growthStrain = 0;
    tick(state, 1);
    expect(state.ce).toBeGreaterThan(ceBefore);
    expect(state.lifetimeCE).toBeGreaterThan(lifetimeBefore);
    expect(state.ce - ceBefore).toBeCloseTo(state.lifetimeCE - lifetimeBefore, 5);
    const summary = getEconomySummary(state);
    expect(summary.primeIncome).toBeGreaterThan(0);
    expect(summary.netPerSecond).toBeGreaterThan(0);
  });

  it('stabilises any timeline with fatigue on repeated use', () => {
    const state = withBranch();
    const branch = state.branches[0];
    branch.stability = 40;
    branch.anomalySeverity = 2;
    state.ce = 500;

    const baseCost = getStabiliseCost(branch, state.time);
    expect(baseCost).toBe(BALANCE.stabiliseBaseCost + BALANCE.stabilisePerTier + BALANCE.stabilisePerSeverity * 2);
    const baseGain = getStabiliseRestore(state, branch);
    expect(baseGain).toBe(BALANCE.stabiliseRestore);

    const first = stabiliseBranch(state, branch.id);
    expect(first.ok).toBe(true);
    expect(branch.stability).toBe(40 + baseGain);
    expect(branch.anomalySeverity).toBe(1);
    expect(getStabiliseHeat(state, branch)).toBeCloseTo(BALANCE.stabiliseHeatGain, 5);

    branch.stability = 30;
    const hotCost = getStabiliseCost(branch, state.time);
    const hotGain = getStabiliseRestore(state, branch);
    const unheatedCost = BALANCE.stabiliseBaseCost + BALANCE.stabilisePerTier + BALANCE.stabilisePerSeverity;
    expect(hotCost).toBeGreaterThan(unheatedCost);
    expect(hotGain).toBeLessThan(baseGain);
    const second = stabiliseBranch(state, branch.id);
    expect(second.ok).toBe(true);
    expect(branch.stability).toBe(30 + hotGain);
    expect(branch.anomalySeverity).toBe(0);
    expect(state.stats.anomaliesResolved).toBe(1);

    // Fatigue fades over time.
    state.time += 15;
    expect(getStabiliseHeat(state, branch)).toBe(0);
    expect(getStabiliseRestore(state, branch)).toBe(BALANCE.stabiliseRestore);

    state.ce = 0;
    expect(stabiliseBranch(state, branch.id).ok).toBe(false);
  });

  it('buys amplify and reinforce up to max level', () => {
    const state = withBranch();
    const branch = state.branches[0];
    state.ce = 5000;
    const before = getBranchStats(state, branch);
    expect(buyUpgrade(state, branch.id, 'amplify').ok).toBe(true);
    const afterAmplify = getBranchStats(state, branch);
    expect(branch.upgrades.amplify).toBe(1);
    expect(afterAmplify.grossIncome).toBeGreaterThan(before.grossIncome);
    expect(afterAmplify.load).toBeGreaterThan(before.load);
    expect(afterAmplify.anomalyRisk).toBeGreaterThan(before.anomalyRisk);

    expect(buyUpgrade(state, branch.id, 'reinforce').ok).toBe(true);
    const afterReinforce = getBranchStats(state, branch);
    expect(afterReinforce.stabilityEq).toBeGreaterThan(afterAmplify.stabilityEq);
    expect(afterReinforce.maintenance).toBeGreaterThan(afterAmplify.maintenance);

    for (let i = 2; i <= UPGRADES.amplify.maxLevel; i += 1) {
      expect(buyUpgrade(state, branch.id, 'amplify').ok).toBe(true);
    }
    expect(getUpgradeBlockReason(state, branch.id, 'amplify')).toMatch(/Maximum level/);
    expect(buyUpgrade(state, branch.id, 'amplify').ok).toBe(false);
  });

  it('isolates and releases a timeline', () => {
    const state = withBranch();
    const branch = state.branches[0];
    branch.stability = 70;
    const before = getEconomySummary(state);
    const beforeStats = before.branchStats[0];

    expect(toggleContainment(state, branch.id).ok).toBe(true);
    expect(branch.contained).toBe(true);
    const isolated = getEconomySummary(state);
    const isolatedStats = isolated.branchStats[0];
    expect(isolatedStats.grossIncome).toBe(0);
    expect(isolatedStats.netIncome).toBeLessThanOrEqual(0);
    expect(isolatedStats.load).toBeCloseTo(beforeStats.load * BALANCE.containmentLoadFactor, 5);
    expect(isolatedStats.stabilityEq).toBeGreaterThanOrEqual(BALANCE.containmentRecoveryEq);
    expect(isolatedStats.anomalyRisk).toBe(0);

    branch.stability = 20;
    expect(getContainmentBlockReason(state, branch.id)).toMatch(/Release requires stability/);
    expect(toggleContainment(state, branch.id).ok).toBe(false);

    branch.stability = 60;
    expect(toggleContainment(state, branch.id).ok).toBe(true);
    expect(branch.contained).toBe(false);
  });

  it('terminates a timeline for salvage, a related-timeline boost and strain relief', () => {
    const state = createInitialState(13);
    expect(createBranch(state, EV, MINOR).ok).toBe(true);
    expect(createBranch(state, EV, 'writing__temple_scribes').ok).toBe(true);
    const [first, second] = state.branches;
    first.upgrades.amplify = 2;
    first.upgrades.reinforce = 1;
    state.growthStrain = 20;
    state.ce = 0;
    state.lifetimeCE = 0;
    state.stability = 50;
    second.stability = 60;

    const salvage = getTerminateSalvage(first);
    expect(salvage).toBe(Math.round(BRANCH_TYPES.minor.cost * BALANCE.pruneSalvageFactor));

    const result = terminateBranch(state, first.id);
    expect(result.ok).toBe(true);
    expect(state.branches).toHaveLength(1);
    expect(state.branches[0].id).toBe(second.id);
    expect(state.ce).toBe(salvage);
    expect(state.lifetimeCE).toBe(salvage);
    expect(state.growthStrain).toBeCloseTo(20 - BALANCE.growthStrainPruneRelief, 5);
    expect(state.branches[0].stability).toBe(60 + BALANCE.terminateBoostStability);
    expect(state.branches[0].boostUntil).toBe(state.time + BALANCE.terminateBoostDuration);
    expect(getBranchStats(state, state.branches[0]).boosted).toBe(true);
    expect(terminateBranch(state, 'missing').ok).toBe(false);
  });

  it('tracks tree growth strain, warns, drains young branches and fades', () => {
    const state = withBranch();
    const branch = state.branches[0];
    branch.stability = 80;
    state.growthStrain = 100;
    state.stability = 80;

    tick(state, 0.1);
    expect(branch.stability).toBeLessThan(80);
    expect(state.growthStrain).toBeCloseTo(100 - BALANCE.growthStrainDecayPerSecond * 0.1, 5);
    expect(state.history.some((h) => h.text.includes('GROWTH BREAKDOWN'))).toBe(true);
    expect(state.strainWarned).toBe(2);
    const tree = getEconomySummary(state).tree;
    expect(tree.status).toBe('overextended');
    expect(tree.effectiveStrain).toBeGreaterThan(80);

    // Rooting the branch gives strength and slows strain; waiting clears strain.
    state.time = 40;
    runSteps(state, 450, 0.1);
    expect(state.growthStrain).toBe(0);
    const rootedTree = getEconomySummary(state).tree;
    expect(rootedTree.mature).toBe(1);
    expect(rootedTree.status).toBe('stable');
    expect(state.history.some((h) => h.text.includes('Growth strain eased'))).toBe(true);
  });

  it('applies the five game mode presets to start, capacity, costs, income, risk and strain', () => {
    const simple = createInitialState(31, 'simple');
    expect(simple.mode).toBe('simple');
    expect(simple.ce).toBe(220);
    expect(simple.stability).toBe(100);
    expect(getLoadInfo(simple).capacity).toBe(145);
    expect(getCreateCost(simple, 'minor')).toBe(Math.round(35 * 0.75));
    expect(createBranch(simple, EV, MINOR).ok).toBe(true);
    expect(simple.growthStrain).toBeCloseTo(BALANCE.growthStrainPerBranch * 0.5, 5);

    const hard = createInitialState(32, 'hard');
    expect(hard.ce).toBe(115);
    expect(hard.stability).toBe(85);
    expect(getLoadInfo(hard).capacity).toBe(108);
    expect(getCreateCost(hard, 'minor')).toBe(Math.round(35 * 1.15));
    expect(getUpgradeCost('minor', 'amplify', 0, 'hard')).toBe(Math.round(21 * 1.15));
    expect(createBranch(hard, EV, MINOR).ok).toBe(true);
    expect(hard.growthStrain).toBeCloseTo(BALANCE.growthStrainPerBranch * 1.25, 5);

    const complex = createInitialState(33, 'complex');
    expect(complex.ce).toBe(90);
    expect(complex.stability).toBe(80);
    expect(getLoadInfo(complex).capacity).toBe(100);
    expect(getCreateCost(complex, 'minor')).toBe(Math.round(35 * 1.35));
    // Complex capacity fits one Epoch timeline, but not a second.
    complex.ce = 5000;
    complex.era = 2;
    expect(createBranch(complex, EPOCH_EVENT, EPOCH_OUTCOME.id).ok).toBe(true);
    expect(createBranch(complex, EPOCH_EVENT, EPOCH_OUTCOME.id).ok).toBe(false);

    const normal = createInitialState(40, 'normal');
    const easy = createInitialState(40, 'simple');
    expect(getLoadInfo(normal).capacity).toBe(120);
    normal.stability = 90;
    easy.stability = 90;
    createBranch(normal, EV, MINOR);
    createBranch(easy, EV, MINOR);
    normal.growthStrain = 0;
    easy.growthStrain = 0;
    normal.branches[0].stability = 80;
    easy.branches[0].stability = 80;
    const normalStats = getBranchStats(normal, normal.branches[0]);
    const easyStats = getBranchStats(easy, easy.branches[0]);
    expect(easyStats.grossIncome / normalStats.grossIncome).toBeCloseTo(1.35, 4);
    expect(easyStats.anomalyRisk / normalStats.anomalyRisk).toBeCloseTo(0.3, 4);
    expect(getEconomySummary(easy).primeIncome / getEconomySummary(normal).primeIncome).toBeCloseTo(1.35, 4);
  });

  it('rises to a new era at the lifetime CE threshold', () => {
    const state = createInitialState(2);
    state.lifetimeCE = 1200;
    tick(state, 0.1);
    expect(state.era).toBe(1);
    expect(state.history.some((h) => h.text.includes('NEW ERA'))).toBe(true);
    state.lifetimeCE = 12000;
    tick(state, 0.1);
    expect(state.era).toBe(2);
  });

  it('supports pause, speed and controls', () => {
    const state = createInitialState(4);
    setSimulationSpeed(state, 99);
    expect(state.speed).toBe(BALANCE.maxSpeed);
    setSimulationSpeed(state, 2);
    expect(state.speed).toBe(2);
    const t = state.time;
    togglePauseSimulation(state);
    expect(state.paused).toBe(true);
    tick(state, 1);
    expect(state.time).toBe(t);
    togglePauseSimulation(state);
    tick(state, 1);
    expect(state.time).toBe(t + 1);
  });

  it('starts a collapse countdown at zero stability and collapses after the timer', () => {
    const state = withBranch();
    const baseBranch = state.branches[0];
    // Build an overcapacity, fully anomalous network so the stability target is 0.
    state.branches = Array.from({ length: 8 }, (_, i) => {
      const b: Branch = {
        ...baseBranch,
        id: `tl-t${i + 1}`,
        name: `Test ${i + 1}`,
        typeId: 'epoch',
        createdAt: 0,
        stability: 20,
        anomalySeverity: 3,
        nextAnomalyGrowthAt: 999,
        upgrades: { amplify: 0, reinforce: 0 },
        contained: false,
        boostUntil: 0,
        stabiliseHeat: 0,
        lastStabiliseAt: -999,
      };
      return b;
    });
    state.time = 30;
    state.stability = 0;
    expect(getEconomySummary(state).stabilityTarget).toBe(0);
    runSteps(state, 10, 0.1);
    expect(state.collapseWarned).toBe(true);
    expect(state.collapsed).toBe(false);
    expect(getNextAnomalyBranch(state)?.id).toBe('tl-t1');

    runSteps(state, 320, 0.1);
    expect(state.collapsed).toBe(true);
    expect(state.paused).toBe(true);
    expect(state.history.some((h) => h.text.includes('TOTAL CONVERGENCE'))).toBe(true);
  });
});
