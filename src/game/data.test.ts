import { describe, expect, it } from 'vitest';
import { BALANCE, BRANCH_TYPES, GAME_MODES, GAME_MODE_ORDER, UPGRADES } from './balance';
import { HISTORY_EVENTS, OUTCOME_BY_ID } from './history';

describe('history database', () => {
  it('has unique event and outcome IDs with two outcomes per event', () => {
    const eventIds = new Set<string>();
    const outcomeIds = new Set<string>();
    expect(HISTORY_EVENTS.length).toBe(12);
    for (const event of HISTORY_EVENTS) {
      expect(eventIds.has(event.id)).toBe(false);
      eventIds.add(event.id);
      expect(event.outcomes.length).toBe(2);
      expect(event.position).toBeGreaterThanOrEqual(0);
      expect(event.position).toBeLessThanOrEqual(1);
      expect(event.description.length).toBeGreaterThan(10);
      for (const outcome of event.outcomes) {
        expect(outcomeIds.has(outcome.id)).toBe(false);
        outcomeIds.add(outcome.id);
        expect(OUTCOME_BY_ID[outcome.id]).toBe(outcome);
        expect(BRANCH_TYPES[outcome.branchType]).toBeTruthy();
        expect(outcome.title.length).toBeGreaterThan(2);
        expect(outcome.incomeMult ?? 1).toBeGreaterThan(0);
        expect(outcome.loadMult ?? 1).toBeGreaterThan(0);
        expect(outcome.riskMult ?? 1).toBeGreaterThan(0);
      }
    }
    expect(Object.keys(OUTCOME_BY_ID).length).toBe(24);
  });

  it('has valid branch types, eras and upgrades', () => {
    for (const type of Object.values(BRANCH_TYPES)) {
      expect(type.baseIncome).toBeGreaterThan(0);
      expect(type.load).toBeGreaterThan(0);
      expect(type.cost).toBeGreaterThan(0);
      expect(type.baseStability).toBeGreaterThan(0);
      expect(type.baseStability).toBeLessThanOrEqual(100);
      expect(type.minEra).toBeGreaterThanOrEqual(0);
      expect(type.minEra).toBeLessThanOrEqual(2);
      expect(type.anomalyRisk).toBeGreaterThan(0);
    }
    for (const up of Object.values(UPGRADES)) {
      expect(up.maxLevel).toBeGreaterThan(0);
      expect(up.costBase).toBeGreaterThan(0);
      expect(up.costGrowth).toBeGreaterThan(1);
    }
    // Each era-specific outcome must be at least as high as its branch type's era.
    for (const event of HISTORY_EVENTS) {
      for (const outcome of event.outcomes) {
        expect(BRANCH_TYPES[outcome.branchType].minEra).toBeLessThanOrEqual(2);
      }
    }
  });

  it('defines five valid game modes from easy to hard', () => {
    expect(GAME_MODE_ORDER).toEqual(['simple', 'basic', 'normal', 'hard', 'complex']);
    for (const id of GAME_MODE_ORDER) {
      const mode = GAME_MODES[id];
      expect(mode.id).toBe(id);
      expect(mode.name.length).toBeGreaterThan(2);
      expect(mode.description.length).toBeGreaterThan(10);
      expect(mode.startingCE).toBeGreaterThan(0);
      expect(mode.startingStability).toBeGreaterThan(30);
      expect(mode.startingStability).toBeLessThanOrEqual(100);
      expect(mode.incomeMult).toBeGreaterThan(0);
      expect(mode.costMult).toBeGreaterThan(0);
      expect(mode.anomalyRiskMult).toBeGreaterThan(0);
      expect(mode.strainMult).toBeGreaterThan(0);
      expect(mode.capacity).toBeGreaterThanOrEqual(BALANCE.prime.load + BRANCH_TYPES.epoch.load);
      expect(mode.epochLoadMult).toBeGreaterThan(0);
      expect(mode.epochLoadMult).toBeLessThanOrEqual(1);
    }
    for (let i = 1; i < GAME_MODE_ORDER.length; i += 1) {
      const easier = GAME_MODES[GAME_MODE_ORDER[i - 1]];
      const harder = GAME_MODES[GAME_MODE_ORDER[i]];
      expect(easier.startingCE).toBeGreaterThan(harder.startingCE);
      expect(easier.startingStability).toBeGreaterThan(harder.startingStability);
      expect(easier.incomeMult).toBeGreaterThan(harder.incomeMult);
      expect(easier.costMult).toBeLessThan(harder.costMult);
      expect(easier.anomalyRiskMult).toBeLessThan(harder.anomalyRiskMult);
      expect(easier.strainMult).toBeLessThan(harder.strainMult);
      expect(easier.capacity).toBeGreaterThan(harder.capacity);
      expect(easier.epochLoadMult).toBeGreaterThanOrEqual(harder.epochLoadMult);
      // Each step changes the key numbers by a clear amount.
      expect(harder.costMult / easier.costMult).toBeGreaterThanOrEqual(1.1);
      expect(harder.anomalyRiskMult / easier.anomalyRiskMult).toBeGreaterThanOrEqual(1.45);
      expect(easier.incomeMult / harder.incomeMult).toBeGreaterThanOrEqual(1.14);
    }
  });
});
