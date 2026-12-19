import { describe, expect, it } from 'vitest';
import { BALANCE, BRANCH_TYPES, GAME_MODE_ORDER, GAME_MODES, UPGRADES } from './balance';
import { getEconomySummary, getUpgradeCost } from './economy';
import {
  buyUpgrade,
  createBranch,
  createInitialState,
  getOutcomeBlockReason,
  getStabiliseCost,
  stabiliseBranch,
  terminateBranch,
  tick,
  toggleContainment,
} from './engine';
import { HISTORY_EVENTS } from './history';
import type { BranchTypeId, GameModeId, GameState } from './types';

interface Candidate {
  eventId: string;
  outcomeId: string;
  incomeMult: number;
  stabilityMod: number;
}

function candidates(typeId: BranchTypeId): Candidate[] {
  return HISTORY_EVENTS.flatMap((event) =>
    event.outcomes
      .filter((o) => o.branchType === typeId)
      .map((o) => ({
        eventId: event.id,
        outcomeId: o.id,
        incomeMult: o.incomeMult ?? 1,
        stabilityMod: o.stabilityMod ?? 0,
      })),
  ).sort((a, b) => b.incomeMult - a.incomeMult || b.stabilityMod - a.stabilityMod);
}

const CANDIDATES: Record<BranchTypeId, Candidate[]> = {
  minor: candidates('minor'),
  major: candidates('major'),
  epoch: candidates('epoch'),
};

/** Simple scripted player: stabilise anomalies and weak branches, expand when strain allows, upgrade when rich. */
function botStep(state: GameState): void {
  const summary = getEconomySummary(state);

  for (const branch of state.branches) {
    const cost = getStabiliseCost(branch, state.time);
    if (branch.anomalySeverity > 0 && state.ce >= cost) {
      stabiliseBranch(state, branch.id);
    } else if (!branch.contained && branch.stability < 45 && state.ce >= cost) {
      stabiliseBranch(state, branch.id);
    }
    if (branch.contained && branch.stability >= 60) toggleContainment(state, branch.id);
  }

  if (state.ce > 120 && state.stability < 80) {
    const target = state.branches.find(
      (b) =>
        !b.contained &&
        b.upgrades.reinforce < UPGRADES.reinforce.maxLevel &&
        state.ce >= getUpgradeCost(b.typeId, 'reinforce', b.upgrades.reinforce, state.mode),
    );
    if (target) buyUpgrade(state, target.id, 'reinforce');
  }

  if (summary.tree.effectiveStrain < 35) {
    let created = false;
    for (const typeId of ['epoch', 'major', 'minor'] as BranchTypeId[]) {
      if (created) break;
      if (typeId === 'epoch' && (state.era < 2 || state.branches.length < 2)) continue;
      if (typeId === 'major' && state.era < 1) continue;
      const existing = state.branches.filter((b) => b.typeId === typeId).length;
      const list = CANDIDATES[typeId];
      for (let i = 0; i < list.length; i += 1) {
        const c = list[(existing + i) % list.length];
        if (getOutcomeBlockReason(state, c.eventId, c.outcomeId) === null) {
          created = createBranch(state, c.eventId, c.outcomeId).ok;
          break;
        }
      }
    }
  }

  if (state.ce > 250) {
    const target = state.branches
      .filter((b) => !b.contained && b.upgrades.amplify < UPGRADES.amplify.maxLevel)
      .sort((a, b) => (b.typeId === 'major' ? 1 : 0) - (a.typeId === 'major' ? 1 : 0))[0];
    if (target && state.ce >= getUpgradeCost(target.typeId, 'amplify', target.upgrades.amplify, state.mode) + 40) {
      buyUpgrade(state, target.id, 'amplify');
    }
  }

  for (const branch of state.branches) {
    if (branch.stability < 15 && branch.anomalySeverity >= 2 && state.ce < getStabiliseCost(branch, state.time)) {
      terminateBranch(state, branch.id);
      break;
    }
  }
}

function steadyNet(state: GameState, warmup: number, measure: number): number {
  const step = (seconds: number, collect: boolean): number => {
    let netSum = 0;
    let samples = 0;
    for (let i = 0; i < Math.round(seconds / 0.1); i += 1) {
      tick(state, 0.1);
      for (const branch of state.branches) {
        if (branch.anomalySeverity > 0 && state.ce >= getStabiliseCost(branch, state.time)) {
          stabiliseBranch(state, branch.id);
        }
      }
      if (collect && i % 10 === 0) {
        netSum += getEconomySummary(state).netPerSecond;
        samples += 1;
      }
    }
    return samples > 0 ? netSum / samples : 0;
  };
  step(warmup, false);
  return step(measure, true);
}

interface RunResult {
  collapsed: boolean;
  lifetimeCE: number;
  era1At: number | null;
  anomaliesResolved: number;
  branchesCreated: number;
  maxStrain: number;
}

function playRun(mode: GameModeId, seed: number, seconds = 180): RunResult {
  const state = createInitialState(seed, mode);
  let era1At: number | null = null;
  let maxStrain = 0;
  for (let i = 0; i < Math.round(seconds / 0.1); i += 1) {
    if (state.collapsed) break;
    botStep(state);
    tick(state, 0.1);
    if (era1At === null && state.era >= 1) era1At = state.time;
    if (i % 50 === 0) maxStrain = Math.max(maxStrain, getEconomySummary(state).tree.effectiveStrain);
  }
  return {
    collapsed: state.collapsed,
    lifetimeCE: state.lifetimeCE,
    era1At,
    anomaliesResolved: state.stats.anomaliesResolved,
    branchesCreated: state.stats.branchesCreated,
    maxStrain,
  };
}

describe('mode balance over short scripted runs', () => {
  const seeds = [101, 202, 303];
  const results = Object.fromEntries(
    GAME_MODE_ORDER.map((mode) => [mode, seeds.map((seed) => playRun(mode, seed))]),
  ) as Record<GameModeId, RunResult[]>;
  const avg = (mode: GameModeId, key: 'lifetimeCE' | 'anomaliesResolved' | 'branchesCreated' | 'maxStrain') =>
    results[mode].reduce((sum, r) => sum + r[key], 0) / seeds.length;
  const avgEra1 = (mode: GameModeId) => {
    const times = results[mode].map((r) => r.era1At);
    return times.every((t) => t !== null) ? times.reduce((a, b) => a! + b!, 0)! / seeds.length : Infinity;
  };

  it('keeps every mode playable without collapse for an active player', () => {
    for (const mode of GAME_MODE_ORDER) {
      for (const run of results[mode]) {
        expect(run.collapsed).toBe(false);
        expect(run.branchesCreated).toBeGreaterThan(2);
      }
    }
  });

  it('makes each step harder in income, pacing and anomaly pressure', () => {
    for (let i = 1; i < GAME_MODE_ORDER.length; i += 1) {
      const easier = GAME_MODE_ORDER[i - 1];
      const harder = GAME_MODE_ORDER[i];
      expect(avg(easier, 'lifetimeCE')).toBeGreaterThan(avg(harder, 'lifetimeCE') * 1.15);
      expect(avgEra1(easier)).toBeLessThan(avgEra1(harder));
      expect(avg(harder, 'anomaliesResolved')).toBeGreaterThanOrEqual(avg(easier, 'anomaliesResolved'));
    }
    expect(avg('complex', 'lifetimeCE')).toBeLessThan(avg('simple', 'lifetimeCE') * 0.45);
    expect(avg('complex', 'anomaliesResolved')).toBeGreaterThan(avg('simple', 'anomaliesResolved') + 5);
    expect(avg('complex', 'maxStrain')).toBeGreaterThan(avg('simple', 'maxStrain'));
  });

  it('makes a Complex Epoch timeline at Age of Horizons out-earn a strong pre-Epoch setup', () => {
    const setup = () => {
      const state = createInitialState(4242, 'complex');
      state.era = 2;
      state.lifetimeCE = 20000;
      state.ce = 100000;
      state.time = 1000;
      return state;
    };

    // Reference: three amplified timelines at 83% load (High).
    const reference = setup();
    createBranch(reference, 'printing', 'printing__printing_revolution');
    createBranch(reference, 'computing', 'computing__networked_mind');
    createBranch(reference, 'electricity', 'electricity__electric_age');
    const [printing, networked, electric] = reference.branches.map((b) => b.id);
    buyUpgrade(reference, printing, 'amplify');
    buyUpgrade(reference, networked, 'amplify');
    buyUpgrade(reference, networked, 'amplify');
    buyUpgrade(reference, electric, 'amplify');
    buyUpgrade(reference, electric, 'amplify');
    buyUpgrade(reference, electric, 'amplify');
    expect(getEconomySummary(reference).load.level).toBe('high');

    // One Epoch timeline (The Mirror Intelligence) at Age of Horizons.
    const epoch = setup();
    expect(createBranch(epoch, 'ai', 'ai__mirror_intelligence').ok).toBe(true);
    const epochLoad = getEconomySummary(epoch).load;
    expect(epochLoad.totalLoad).toBeCloseTo(
      BALANCE.prime.load + BRANCH_TYPES.epoch.load * GAME_MODES.complex.epochLoadMult,
      5,
    );
    expect(epochLoad.level).toBe('high');
    // One Minor timeline still fits next to it at High load; a second Epoch does not.
    expect(createBranch(epoch, 'printing', 'printing__printing_revolution').ok).toBe(true);
    expect(getEconomySummary(epoch).load.level).toBe('high');
    expect(getOutcomeBlockReason(epoch, 'moon', 'moon__lunar_republic')).toMatch(/Capacity exceeded/);

    const epochSolo = setup();
    createBranch(epochSolo, 'ai', 'ai__mirror_intelligence');
    const referenceNet = steadyNet(reference, 40, 90);
    const epochNet = steadyNet(epochSolo, 40, 90);
    expect(epochNet).toBeGreaterThan(referenceNet * 1.12);
  });
});
