import { describe, expect, it } from 'vitest';
import { BALANCE } from './balance';
import {
  formatCE,
  formatRate,
  getBranchLoad,
  getBranchStats,
  getCreateCost,
  getEconomySummary,
  getLoadInfo,
  getTreeStatus,
  getUpgradeCost,
} from './economy';
import { createBranch, createInitialState, runSteps } from './engine';

const MINOR_EVENT = 'writing';
const MINOR_OUTCOME = 'writing__living_archive';

function stateWithBranch() {
  const state = createInitialState(42);
  const result = createBranch(state, MINOR_EVENT, MINOR_OUTCOME);
  expect(result.ok).toBe(true);
  return state;
}

describe('economy', () => {
  it('computes initial load and load bands', () => {
    const state = createInitialState(1);
    const load = getLoadInfo(state);
    expect(load.totalLoad).toBe(BALANCE.prime.load);
    expect(load.capacity).toBe(BALANCE.baseCapacity);
    expect(load.ratio).toBeCloseTo(15 / 120, 5);
    expect(load.percent).toBe(13);
    expect(load.level).toBe('optimal');
    expect(load.efficiency).toBe(1);
    expect(getLoadInfo(state).branchesLoad).toBe(0);
  });

  it('computes tree vigor, strain mitigation and status', () => {
    const state = createInitialState(7);
    createBranch(state, MINOR_EVENT, MINOR_OUTCOME);
    createBranch(state, MINOR_EVENT, 'writing__temple_scribes');
    state.time = 25;
    state.branches[0].createdAt = 0; // rooted
    state.branches[1].createdAt = 20; // young
    state.growthStrain = 50;
    const tree = getTreeStatus(state);
    expect(tree.rooted).toBeCloseTo(1 + BALANCE.treeYoungWeight, 5);
    expect(tree.mature).toBe(1);
    expect(tree.young).toBe(1);
    expect(tree.vigorIncomeBonus).toBeCloseTo(1.3 * BALANCE.treeVigorIncomeBonus, 5);
    expect(tree.vigorStabilityBonus).toBeCloseTo(1.3 * BALANCE.treeVigorStabilityBonus, 5);
    expect(tree.strain).toBe(50);
    expect(tree.strainMitigation).toBeCloseTo(1.3 * BALANCE.growthStrainRootMitigation, 5);
    expect(tree.effectiveStrain).toBeCloseTo(50 * (1 - tree.strainMitigation), 5);
    expect(tree.status).toBe('growing');
    expect(tree.primeIncomeMult).toBeLessThan(1 + tree.vigorIncomeBonus);
    expect(tree.anomalyRiskMult).toBeGreaterThan(1);
    expect(tree.anomalyRiskMult).toBeCloseTo((1 - tree.riskReduction) * (1 + tree.riskIncrease), 5);
  });

  it('raises create cost per same-type branch and scales upgrade cost', () => {
    const state = createInitialState(3);
    expect(getCreateCost(state, 'minor')).toBe(35);
    createBranch(state, MINOR_EVENT, MINOR_OUTCOME);
    expect(getCreateCost(state, 'minor')).toBe(Math.round(35 * 1.08));
    expect(getUpgradeCost('minor', 'amplify', 0)).toBe(21);
    expect(getUpgradeCost('minor', 'amplify', 1)).toBe(38);
    expect(getUpgradeCost('minor', 'reinforce', 0)).toBe(18);
    expect(getUpgradeCost('major', 'amplify', 0)).toBe(90);
    expect(getUpgradeCost('minor', 'amplify', 0, 'simple')).toBe(Math.round(21 * 0.75));
    expect(getUpgradeCost('minor', 'amplify', 0, 'complex')).toBe(Math.round(21 * 1.35));
  });

  it('gives a branch less income and more load when strained or breaching', () => {
    const state = stateWithBranch();
    const branch = state.branches[0];
    expect(getBranchLoad(branch)).toBeCloseTo(8 * branch.loadMult, 5);
    const base = getBranchStats(state, branch);
    state.growthStrain = 100;
    const strained = getBranchStats(state, branch);
    expect(strained.load).toBe(base.load);
    expect(strained.anomalyRisk).toBeGreaterThan(base.anomalyRisk);
    // Fill load into breach.
    const extra = createInitialState(9);
    extra.branches = Array.from({ length: 14 }, (_, i) => ({
      ...branch,
      id: `tl-x${i}`,
      loadMult: 1,
      contained: false,
      upgrades: { amplify: 0, reinforce: 0 },
    }));
    const load = getLoadInfo(extra);
    expect(load.level).toBe('breach');
    expect(load.efficiency).toBe(BALANCE.loadEfficiencyBreach);
    const summary = getEconomySummary(extra);
    expect(summary.load.level).toBe('breach');
    expect(summary.activeBranches).toBe(14);
  });

  it('formats CE and rates', () => {
    expect(formatCE(12.34)).toBe('12');
    expect(formatCE(150)).toBe('150');
    expect(formatCE(12345)).toBe('12.3K');
    expect(formatCE(2_500_000)).toBe('2.50M');
    expect(formatRate(4.567)).toBe('4.57/s');
    expect(formatRate(12.34)).toBe('12.3/s');
    expect(formatRate(1234)).toBe('1.23K/s');
    expect(formatRate(-3.2)).toBe('-3.20/s');
  });

  it('strengthens Prime and rooted branches with tree vigor', () => {
    const state = createInitialState(11);
    createBranch(state, MINOR_EVENT, MINOR_OUTCOME);
    const before = getEconomySummary(state);
    state.time = 25;
    runSteps(state, 1, 0.1);
    const after = getEconomySummary(state);
    expect(after.tree.mature).toBe(1);
    expect(after.tree.primeIncomeMult).toBeGreaterThan(before.tree.primeIncomeMult);
    expect(after.tree.vigorStabilityBonus).toBeGreaterThan(before.tree.vigorStabilityBonus);
  });
});
