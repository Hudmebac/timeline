import { AudioEngine } from '../audio/AudioEngine';
import { GAME_MODES } from '../game/balance';
import { getLoadInfo } from '../game/economy';
import {
  buyUpgrade as buyUpgradeAction,
  createBranch as createBranchAction,
  createInitialState,
  getNextAnomalyBranch,
  setSimulationSpeed,
  stabiliseBranch,
  terminateBranch as terminateBranchAction,
  tick,
  toggleContainment as toggleContainmentAction,
  togglePauseSimulation,
} from '../game/engine';
import { hasSave, loadFromStorage, writeSave } from '../game/save';
import { DEFAULT_SETTINGS, loadSettings, persistSettings, type GameSettings } from '../game/settings';
import type { ActionOutcome, GameModeId, GameState, UpgradeId } from '../game/types';
import type { Selection, TimelineRenderer } from '../render/TimelineRenderer';

export type Screen = 'menu' | 'howto' | 'game';
export type ToastKind = 'success' | 'warning' | 'danger' | 'info' | 'discovery';

export interface Toast {
  id: number;
  text: string;
  kind: ToastKind;
  expiresAt: number;
}

const TOAST_DURATION_MS = 5000;

/** Bridges the pure simulation to React, canvas, audio and storage. */
export class GameController {
  state: GameState | null = null;
  screen: Screen = 'menu';
  selection: Selection = null;
  selectedMode: GameModeId = 'normal';
  settings: GameSettings = loadSettings();
  audio: AudioEngine;

  version = 0;
  toasts: Toast[] = [];
  fps = 60;

  private listeners = new Set<() => void>();
  private renderer: TimelineRenderer | null = null;
  private raf = 0;
  private hiddenInterval = 0;
  private lastFrame = 0;
  private accumulator = 0;
  private uiEmitTimer = 0;
  private autosaveTimer = 0;
  private toastSeq = 1;
  private lastLogSeen = 0;
  private moodTimer = 0;
  private initialized = false;
  private audioUnlockBound = false;
  private visibilityHandler: (() => void) | null = null;
  private beforeUnloadHandler: (() => void) | null = null;

  constructor() {
    this.audio = new AudioEngine(this.settings);
  }

  init(): void {
    if (this.initialized) return;
    this.initialized = true;
    const saved = loadFromStorage();
    if (saved.ok && saved.state) this.selectedMode = saved.state.mode;
    this.bindGlobalEvents();
    this.lastFrame = performance.now();
    this.raf = requestAnimationFrame(this.loop);
    this.hiddenInterval = window.setInterval(this.hiddenTick, 250);
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    window.clearInterval(this.hiddenInterval);
    if (this.visibilityHandler) document.removeEventListener('visibilitychange', this.visibilityHandler);
    if (this.beforeUnloadHandler) window.removeEventListener('beforeunload', this.beforeUnloadHandler);
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getVersion = (): number => this.version;

  private emit(scanLogs = false): void {
    if (scanLogs && this.state) {
      let maxId = this.lastLogSeen;
      for (const log of this.state.history) {
        if (log.id > maxId) maxId = log.id;
        if (log.id > this.lastLogSeen && log.toast) this.pushToast(log.text, this.kindToToast(log.kind));
      }
      if (maxId > this.lastLogSeen) this.lastLogSeen = maxId;
    }
    this.version += 1;
    for (const listener of this.listeners) listener();
  }

  private kindToToast(kind: string): ToastKind {
    switch (kind) {
      case 'danger':
        return 'danger';
      case 'warning':
        return 'warning';
      case 'success':
        return 'success';
      default:
        return 'info';
    }
  }

  pushToast(text: string, kind: ToastKind = 'info'): void {
    const clean = text.length > 220 ? `${text.slice(0, 217)}…` : text;
    this.toasts.push({ id: this.toastSeq++, text: clean, kind, expiresAt: Date.now() + TOAST_DURATION_MS });
    if (this.toasts.length > 4) this.toasts.splice(0, this.toasts.length - 4);
  }

  dismissToast(id: number): void {
    const before = this.toasts.length;
    this.toasts = this.toasts.filter((t) => t.id !== id);
    if (this.toasts.length !== before) this.emit(false);
  }

  private bindGlobalEvents(): void {
    if (!this.audioUnlockBound && typeof window !== 'undefined') {
      this.audioUnlockBound = true;
      const unlock = () => {
        void this.audio.unlock().then(() => {
          this.audio.applySettings(this.settings);
          this.applyMood();
        });
      };
      window.addEventListener('pointerdown', unlock, { capture: true });
      window.addEventListener('keydown', unlock, { capture: true });
    }
    this.visibilityHandler = () => {
      this.lastFrame = performance.now();
      this.accumulator = 0;
      if (document.hidden && this.state && this.screen === 'game' && !this.state.collapsed) writeSave(this.state);
    };
    document.addEventListener('visibilitychange', this.visibilityHandler);
    this.beforeUnloadHandler = () => {
      if (this.state && this.screen === 'game' && !this.state.collapsed) writeSave(this.state);
    };
    window.addEventListener('beforeunload', this.beforeUnloadHandler);
  }

  private expireToasts(): void {
    if (this.toasts.length === 0) return;
    const current = Date.now();
    const remaining = this.toasts.filter((t) => t.expiresAt > current);
    if (remaining.length !== this.toasts.length) {
      this.toasts = remaining;
      this.emit(false);
    }
  }

  private loop = (now: number): void => {
    const rawDt = (now - this.lastFrame) / 1000;
    this.lastFrame = now;
    const dt = Math.min(0.25, Math.max(0, rawDt));
    this.expireToasts();
    if (!document.hidden) this.simulate(dt);
    this.raf = requestAnimationFrame(this.loop);
  };

  private hiddenTick = (): void => {
    if (!document.hidden) return;
    const now = performance.now();
    const rawDt = (now - this.lastFrame) / 1000;
    this.lastFrame = now;
    this.expireToasts();
    this.simulate(Math.min(1, Math.max(0, rawDt)));
  };

  private simulate(dt: number): void {
    const s = this.state;
    if (s && this.screen === 'game' && !s.paused && !s.collapsed) {
      this.accumulator += dt * s.speed;
      let steps = 0;
      while (this.accumulator >= 0.1 && steps < 20) {
        tick(s, 0.1);
        this.accumulator -= 0.1;
        steps += 1;
        if (s.collapsed) {
          this.accumulator = 0;
          break;
        }
      }
      if (steps >= 20) this.accumulator = 0;

      this.uiEmitTimer += dt;
      if (this.uiEmitTimer >= 0.09 || s.collapsed) {
        this.uiEmitTimer = 0;
        this.emit(true);
      }
      this.moodTimer += dt;
      if (this.moodTimer >= 1.2) {
        this.moodTimer = 0;
        this.applyMood();
      }
      this.autosaveTimer += dt;
      if (this.autosaveTimer >= 12) {
        this.autosaveTimer = 0;
        if (!s.collapsed) writeSave(s);
      }
    } else {
      this.accumulator = 0;
    }
  }

  private applyMood(): void {
    if (this.screen === 'game' && this.state) {
      const load = getLoadInfo(this.state);
      this.audio.setMood(false, this.state.stability, load.ratio);
    } else {
      this.audio.setMood(true);
    }
  }

  // ── Navigation ─────────────────────────────────────────────────────────────

  goTo(screen: Screen): void {
    if (this.screen === 'game' && screen !== 'game' && this.state && !this.state.collapsed) writeSave(this.state);
    this.screen = screen;
    if (screen !== 'game') this.selection = null;
    this.accumulator = 0;
    this.applyMood();
    this.audio.uiClick();
    this.emit(false);
  }

  goToMenu(): void {
    if (this.state && this.screen === 'game' && !this.state.collapsed) writeSave(this.state);
    this.screen = 'menu';
    this.state = null;
    this.selection = null;
    this.accumulator = 0;
    this.toasts = [];
    this.applyMood();
    this.emit(false);
  }

  // ── Starting / loading / saving ────────────────────────────────────────────

  hasSavedGame(): boolean {
    if (!hasSave()) return false;
    return loadFromStorage().ok;
  }

  /** Play: continue a valid save, otherwise start a new run (and explain rejected saves). */
  play(): void {
    const hadSave = hasSave();
    if (this.hasSavedGame() && this.continueGame()) return;
    const error = hadSave ? loadFromStorage().error : null;
    this.startNewGame();
    if (error) {
      this.pushToast(error, 'warning');
      this.emit(false);
    }
  }

  setMode(mode: GameModeId): void {
    if (!GAME_MODES[mode] || this.selectedMode === mode) return;
    this.selectedMode = mode;
    this.audio.uiTab();
    this.emit(false);
  }

  startNewGame(seed?: number, mode: GameModeId = this.selectedMode): void {
    const chosen = GAME_MODES[mode] ? mode : 'normal';
    this.selectedMode = chosen;
    this.state = createInitialState(seed, chosen);
    this.screen = 'game';
    this.selection = null;
    this.lastLogSeen = this.state.nextLogId - 1;
    this.accumulator = 0;
    this.uiEmitTimer = 0;
    this.autosaveTimer = 0;
    this.toasts = [];
    writeSave(this.state);
    this.applyMood();
    this.emit(false);
  }

  continueGame(): boolean {
    const result = loadFromStorage();
    if (!result.ok || !result.state) {
      this.pushToast(result.error ?? 'Could not load the saved game.', 'warning');
      this.audio.uiDeny();
      this.emit(false);
      return false;
    }
    this.state = result.state;
    this.selectedMode = this.state.mode;
    this.screen = 'game';
    this.selection = null;
    this.lastLogSeen = Math.max(0, this.state.nextLogId - 1);
    this.accumulator = 0;
    this.uiEmitTimer = 0;
    this.autosaveTimer = 0;
    this.toasts = [];
    this.applyMood();
    this.emit(false);
    return true;
  }

  saveNow(): void {
    if (!this.state) return;
    const res = writeSave(this.state);
    this.pushToast(res.ok ? 'Simulation saved.' : res.error ?? 'Could not save.', res.ok ? 'success' : 'danger');
    this.audio.uiClick();
    this.emit(false);
  }

  persistNow(): void {
    if (this.state && !this.state.collapsed) writeSave(this.state);
  }

  // ── Selection and camera ───────────────────────────────────────────────────

  select(selection: Selection): void {
    this.selection = selection;
    this.audio.uiClick();
    this.emit(false);
  }

  attachRenderer(renderer: TimelineRenderer | null): void {
    this.renderer = renderer;
  }

  resetView(immediate = false): void {
    this.renderer?.resetView(immediate);
  }

  focusBranch(branchId: string): void {
    this.selection = { kind: 'branch', id: branchId };
    this.renderer?.focusBranch(branchId);
    this.emit(false);
  }

  focusEvent(eventId: string): void {
    this.selection = { kind: 'event', id: eventId };
    this.renderer?.focusEvent(eventId);
    this.emit(false);
  }

  zoomBy(factor: number): void {
    this.renderer?.zoomBy(factor);
  }

  // ── Actions ────────────────────────────────────────────────────────────────

  private handleOutcome(
    result: ActionOutcome,
    options: { sound?: Parameters<AudioEngine['playSfx']>[0]; failSound?: boolean; save?: boolean } = {},
  ): boolean {
    if (result.ok) {
      if (options.sound) this.audio.playSfx(options.sound);
      if (options.save !== false && this.state) writeSave(this.state);
      this.emit(true);
      return true;
    }
    this.pushToast(result.message, 'warning');
    if (options.failSound !== false) this.audio.uiDeny();
    this.emit(false);
    return false;
  }

  createBranch(eventId: string, outcomeId: string): boolean {
    if (!this.state) return false;
    const res = createBranchAction(this.state, eventId, outcomeId);
    if (res.ok) {
      const created = this.state.branches[this.state.branches.length - 1];
      if (created) this.selection = { kind: 'branch', id: created.id };
    }
    return this.handleOutcome(res, { sound: 'create' });
  }

  stabilise(branchId: string): boolean {
    if (!this.state) return false;
    return this.handleOutcome(stabiliseBranch(this.state, branchId), { sound: 'stabilise' });
  }

  buyUpgrade(branchId: string, upgradeId: UpgradeId): boolean {
    if (!this.state) return false;
    return this.handleOutcome(buyUpgradeAction(this.state, branchId, upgradeId), { sound: 'upgrade' });
  }

  toggleContainment(branchId: string): boolean {
    if (!this.state) return false;
    return this.handleOutcome(toggleContainmentAction(this.state, branchId), { sound: 'stabilise' });
  }

  terminateBranch(branchId: string): boolean {
    if (!this.state) return false;
    const ok = this.handleOutcome(terminateBranchAction(this.state, branchId), { sound: 'terminate' });
    if (ok && this.selection?.kind === 'branch' && this.selection.id === branchId) this.selection = null;
    return ok;
  }

  /** Select and focus the active timeline most in need of help (highest anomaly, then lowest stability). */
  focusWeakestBranch(): boolean {
    const s = this.state;
    if (!s) return false;
    const active = s.branches.filter((b) => !b.contained);
    if (active.length === 0) {
      this.pushToast('No active timelines to fix. Wait for stability to recover or lower the load.', 'info');
      this.emit(false);
      return false;
    }
    const target = [...active].sort(
      (a, b) => b.anomalySeverity - a.anomalySeverity || a.stability - b.stability || a.id.localeCompare(b.id),
    )[0];
    this.focusBranch(target.id);
    return true;
  }

  focusNextAnomaly(): boolean {
    const s = this.state;
    if (!s) return false;
    const target = getNextAnomalyBranch(s);
    if (!target) {
      this.pushToast('No anomalies detected.', 'success');
      this.emit(false);
      return false;
    }
    const list = s.branches.filter((b) => b.anomalySeverity > 0);
    const idx = list.findIndex((b) => b.id === target.id);
    this.focusBranch(target.id);
    this.pushToast(`Anomaly ${idx + 1}/${list.length}: ${target.name} (severity ${target.anomalySeverity}).`, 'warning');
    this.emit(true);
    return true;
  }

  setSpeed(speed: number): void {
    if (!this.state) return;
    setSimulationSpeed(this.state, speed);
    this.audio.uiClick();
    this.persistNow();
    this.emit(false);
  }

  togglePause(): void {
    if (!this.state) return;
    togglePauseSimulation(this.state);
    this.audio.uiToggle(!this.state.paused);
    this.emit(false);
  }

  // ── Settings ───────────────────────────────────────────────────────────────

  updateSettings(patch: Partial<GameSettings>): void {
    this.settings = { ...this.settings, ...patch };
    persistSettings(this.settings);
    this.audio.applySettings(this.settings);
    this.emit(false);
  }

  resetSettings(): void {
    this.updateSettings({ ...DEFAULT_SETTINGS });
  }
}

export const game = new GameController();
