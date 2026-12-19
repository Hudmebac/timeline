import { BALANCE, BRANCH_TYPES, GAME_MODES, UPGRADES } from './balance';
import { createInitialState } from './engine';
import type { Branch, BranchTypeId, GameModeId, GameState, LogEntry, UpgradeId } from './types';

export const SAVE_KEY = 'helios.timelines.save';

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function asNumber(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function asBool(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

function asString(v: unknown, fallback: string): string {
  return typeof v === 'string' ? v : fallback;
}

function clampNum(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function normalizeBranch(value: unknown, index: number, time: number): Branch | null {
  if (!isRecord(value)) return null;
  const typeId = asString(value.typeId, '') as BranchTypeId;
  if (!BRANCH_TYPES[typeId]) return null;
  const id = asString(value.id, `tl-restored-${index + 1}`);
  const upgradesRaw = isRecord(value.upgrades) ? value.upgrades : {};
  const upgrades = {} as Record<UpgradeId, number>;
  for (const id2 of Object.keys(UPGRADES) as UpgradeId[]) {
    upgrades[id2] = clampNum(Math.floor(asNumber(upgradesRaw[id2], 0)), 0, UPGRADES[id2].maxLevel);
  }
  const side = value.side === -1 ? -1 : 1;
  return {
    id,
    name: asString(value.name, `Restored Timeline ${index + 1}`),
    originEventId: asString(value.originEventId, ''),
    outcomeId: asString(value.outcomeId, ''),
    typeId,
    createdAt: clampNum(asNumber(value.createdAt, time), 0, Number.MAX_SAFE_INTEGER),
    stability: clampNum(asNumber(value.stability, BRANCH_TYPES[typeId].baseStability), 0, 100),
    contained: asBool(value.contained, false),
    anomalySeverity: clampNum(Math.floor(asNumber(value.anomalySeverity, 0)), 0, 3),
    nextAnomalyGrowthAt: Math.max(0, asNumber(value.nextAnomalyGrowthAt, 0)),
    upgrades,
    incomeMult: Math.max(0.1, asNumber(value.incomeMult, 1)),
    loadMult: Math.max(0.1, asNumber(value.loadMult, 1)),
    stabilityMod: asNumber(value.stabilityMod, 0),
    riskMult: Math.max(0.1, asNumber(value.riskMult, 1)),
    side,
    lane: Math.max(0, Math.floor(asNumber(value.lane, 0))),
    endX: asNumber(value.endX, 0),
    endY: asNumber(value.endY, 0),
    lastStabiliseAt: asNumber(value.lastStabiliseAt, -999),
    stabiliseHeat: clampNum(asNumber(value.stabiliseHeat, 0), 0, BALANCE.stabiliseMaxHeat),
    boostUntil: Math.max(0, asNumber(value.boostUntil, 0)),
  };
}

export interface SaveResult {
  ok: boolean;
  error?: string;
  state?: GameState;
}

/**
 * Validate a save and return a clean simplified state.
 * Old (pre-simplification) saves are rejected with a readable error.
 */
export function migrateAndValidate(rawInput: unknown): SaveResult {
  let raw: unknown = rawInput;
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch {
      return { ok: false, error: 'Save data is not valid JSON.' };
    }
  }
  if (!isRecord(raw)) return { ok: false, error: 'Save data is not a valid object.' };
  let version: number;
  let payload: Record<string, unknown>;
  if (isRecord(raw.state)) {
    version = asNumber(raw.version, NaN);
    payload = raw.state;
  } else if ('branches' in raw && 'ce' in raw) {
    payload = raw;
    version = asNumber(raw.version, NaN);
  } else {
    return { ok: false, error: 'Save file does not contain game state.' };
  }
  if (!Number.isFinite(version) || version < 1) return { ok: false, error: 'Save file has no valid version.' };
  if (version < BALANCE.saveVersion) {
    return { ok: false, error: 'This save is from an older, more complex version of the game. Start a new run.' };
  }
  if (version > BALANCE.saveVersion) {
    return { ok: false, error: `Save version ${version} is newer than this build supports (${BALANCE.saveVersion}).` };
  }
  if (!Array.isArray(payload.branches)) return { ok: false, error: 'Save file is missing branches.' };
  if (typeof payload.ce !== 'number' || !Number.isFinite(payload.ce)) return { ok: false, error: 'Save file has invalid Chronal Energy.' };
  if (typeof payload.time !== 'number' || !Number.isFinite(payload.time) || payload.time < 0) {
    return { ok: false, error: 'Save file has invalid simulation time.' };
  }
  if (typeof payload.stability !== 'number' || !Number.isFinite(payload.stability)) {
    return { ok: false, error: 'Save file has invalid stability.' };
  }
  if (payload.branches.length > 500) return { ok: false, error: 'Save file contains too many timelines.' };

  const seed = Math.floor(asNumber(payload.seed, 1)) >>> 0 || 1;
  const modeRaw = asString(payload.mode, 'normal') as GameModeId;
  const state = createInitialState(seed, GAME_MODES[modeRaw] ? modeRaw : 'normal');
  state.history = [];
  state.nextLogId = 1;
  state.time = Math.max(0, payload.time);
  state.rng = Math.floor(asNumber(payload.rng, seed)) | 0;
  state.speed = clampNum(Math.round(asNumber(payload.speed, 1)), 1, BALANCE.maxSpeed);
  state.paused = asBool(payload.paused, false);
  state.ce = Math.max(0, payload.ce);
  state.lifetimeCE = Math.max(0, asNumber(payload.lifetimeCE, state.ce));
  state.stability = clampNum(payload.stability, 0, 100);
  state.growthStrain = clampNum(asNumber(payload.growthStrain, 0), 0, 100);
  state.strainWarned = clampNum(Math.floor(asNumber(payload.strainWarned, 0)), 0, 2);
  state.era = clampNum(Math.floor(asNumber(payload.era, 0)), 0, 2) as GameState['era'];
  state.collapseTimer = Math.max(0, asNumber(payload.collapseTimer, 0));
  state.collapseWarned = asBool(payload.collapseWarned, false);
  state.collapsed = asBool(payload.collapsed, false);

  state.branches = [];
  const ids = new Set<string>();
  payload.branches.forEach((entry, index) => {
    const branch = normalizeBranch(entry, index, state.time);
    if (!branch || ids.has(branch.id)) return;
    ids.add(branch.id);
    state.branches.push(branch);
  });
  let maxNum = 1;
  for (const b of state.branches) {
    const m = /^tl-(\d+)$/.exec(b.id);
    if (m) maxNum = Math.max(maxNum, Number(m[1]) + 1);
  }
  state.nextBranchNumber = Math.max(maxNum, Math.floor(asNumber(payload.nextBranchNumber, 1)));

  const statsSrc = isRecord(payload.stats) ? payload.stats : {};
  state.stats = {
    branchesCreated: Math.max(0, Math.floor(asNumber(statsSrc.branchesCreated, state.branches.length))),
    branchesLost: Math.max(0, Math.floor(asNumber(statsSrc.branchesLost, 0))),
    anomaliesResolved: Math.max(0, Math.floor(asNumber(statsSrc.anomaliesResolved, 0))),
    stabiliseActions: Math.max(0, Math.floor(asNumber(statsSrc.stabiliseActions, 0))),
    totalTime: Math.max(0, asNumber(statsSrc.totalTime, state.time)),
  };

  if (Array.isArray(payload.history)) {
    const entries: LogEntry[] = [];
    for (const item of payload.history.slice(-BALANCE.logLimit)) {
      if (!isRecord(item)) continue;
      entries.push({
        id: entries.length + 1,
        t: Math.max(0, asNumber(item.t, 0)),
        text: asString(item.text, ''),
        kind: ['system', 'economy', 'warning', 'danger', 'success', 'event'].includes(String(item.kind))
          ? (item.kind as LogEntry['kind'])
          : 'system',
        toast: false,
      });
    }
    if (entries.length > 0) {
      state.history = entries;
      state.nextLogId = entries.length + 1;
    }
  }
  if (state.history.length === 0) {
    state.history.push({ id: state.nextLogId++, t: state.time, text: 'Saved simulation restored.', kind: 'system', toast: false });
  }
  return { ok: true, state };
}

export function hasSave(): boolean {
  try {
    return typeof window !== 'undefined' && Boolean(window.localStorage?.getItem(SAVE_KEY));
  } catch {
    return false;
  }
}

export function writeSave(state: GameState): { ok: boolean; error?: string } {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return { ok: false, error: 'Storage is not available.' };
    window.localStorage.setItem(SAVE_KEY, JSON.stringify({ version: state.version, savedAt: Date.now(), state }));
    return { ok: true };
  } catch {
    return { ok: false, error: 'Could not write the save to local storage.' };
  }
}

export function loadFromStorage(): SaveResult {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return { ok: false, error: 'Storage is not available.' };
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return { ok: false, error: 'No saved game found.' };
    return migrateAndValidate(raw);
  } catch {
    return { ok: false, error: 'Could not read the save from local storage.' };
  }
}

export function clearSave(): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) window.localStorage.removeItem(SAVE_KEY);
  } catch {
    // Ignore storage errors.
  }
}
