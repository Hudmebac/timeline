import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBranch, createInitialState, runSteps } from './engine';
import { SAVE_KEY, clearSave, hasSave, loadFromStorage, migrateAndValidate, writeSave } from './save';

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => (data.has(k) ? data.get(k)! : null),
    setItem: (k: string, v: string) => { data.set(k, v); },
    removeItem: (k: string) => { data.delete(k); },
    data,
  };
}

afterEach(() => vi.unstubAllGlobals());

describe('save system', () => {
  it('round-trips a current save through serialization', () => {
    const state = createInitialState(77, 'hard');
    expect(createBranch(state, 'writing', 'writing__living_archive').ok).toBe(true);
    state.growthStrain = 18;
    state.branches[0].upgrades.amplify = 2;
    state.branches[0].anomalySeverity = 1;
    state.branches[0].nextAnomalyGrowthAt = 1000;
    runSteps(state, 5, 0.1);

    const result = migrateAndValidate({ version: state.version, savedAt: Date.now(), state: JSON.parse(JSON.stringify(state)) });
    expect(result.ok).toBe(true);
    const loaded = result.state!;
    expect(loaded.ce).toBeCloseTo(state.ce, 5);
    expect(loaded.mode).toBe('hard');
    expect(loaded.seed).toBe(77);
    expect(loaded.time).toBeCloseTo(state.time, 5);
    expect(loaded.growthStrain).toBeCloseTo(state.growthStrain, 5);
    expect(loaded.branches).toHaveLength(1);
    expect(loaded.branches[0].upgrades.amplify).toBe(2);
    expect(loaded.branches[0].anomalySeverity).toBe(1);
    expect(loaded.branches[0].incomeMult).toBe(state.branches[0].incomeMult);
    expect(loaded.stats.branchesCreated).toBe(1);
  });

  it('rejects saves from the older complex version', () => {
    const old = { version: 3, savedAt: 1, state: { ce: 100, time: 10, stability: 80, branches: [] } };
    const result = migrateAndValidate(old);
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/older, more complex version/);
  });

  it('rejects corrupt, invalid and newer saves', () => {
    expect(migrateAndValidate('not json').ok).toBe(false);
    expect(migrateAndValidate(null).ok).toBe(false);
    expect(migrateAndValidate({ version: 4, state: 'bad' }).ok).toBe(false);
    expect(migrateAndValidate({ version: 4, ce: 100, time: 1, stability: 80 }).ok).toBe(false);
    const newer = migrateAndValidate({ version: 99, state: { ce: 100, time: 1, stability: 80, branches: [] } });
    expect(newer.ok).toBe(false);
    expect(newer.error).toMatch(/newer than this build/);
    const noBranches = migrateAndValidate({ version: 4, state: { ce: 100, time: 1, stability: 80 } });
    expect(noBranches.ok).toBe(false);
  });

  it('clamps and repairs missing defaults on load', () => {
    const result = migrateAndValidate({
      version: 4,
      state: {
        seed: -5,
        ce: -10,
        time: 10,
        stability: 250,
        lifetimeCE: -4,
        growthStrain: 999,
        era: 99,
        branches: [
          { id: 'tl-1', typeId: 'minor', stability: 500, anomalySeverity: 9, upgrades: { amplify: 500, reinforce: -3 }, createdAt: 5, name: 'Kept' },
          { id: 'tl-1', typeId: 'minor', name: 'Duplicate ID dropped' },
          { id: 'bad', typeId: 'unknown' },
        ],
      },
    });
    expect(result.ok).toBe(true);
    const state = result.state!;
    expect(state.seed).toBeGreaterThan(0);
    expect(state.mode).toBe('normal');
    expect(state.ce).toBe(0);
    expect(state.stability).toBe(100);
    expect(state.lifetimeCE).toBe(0);
    expect(state.growthStrain).toBe(100);
    expect(state.era).toBe(2);
    expect(state.branches).toHaveLength(1);
    expect(state.branches[0].stability).toBe(100);
    expect(state.branches[0].anomalySeverity).toBe(3);
    expect(state.branches[0].upgrades.amplify).toBe(3);
    expect(state.branches[0].upgrades.reinforce).toBe(0);
    expect(state.nextBranchNumber).toBeGreaterThanOrEqual(2);
  });

  it('writes, reads, detects and clears storage', () => {
    const storage = memoryStorage();
    vi.stubGlobal('window', { localStorage: storage });
    const state = createInitialState(9);
    expect(hasSave()).toBe(false);
    expect(loadFromStorage().ok).toBe(false);
    expect(writeSave(state).ok).toBe(true);
    expect(hasSave()).toBe(true);
    expect(storage.data.has(SAVE_KEY)).toBe(true);
    const loaded = loadFromStorage();
    expect(loaded.ok).toBe(true);
    expect(loaded.state!.seed).toBe(9);
    clearSave();
    expect(hasSave()).toBe(false);
  });
});
