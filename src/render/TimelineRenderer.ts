import { BRANCH_TYPES, ERA_BY_ID } from '../game/balance';
import { getBranchStats, getLoadInfo } from '../game/economy';
import { HISTORY_EVENTS } from '../game/history';
import type { Branch, BranchStats, GameState } from '../game/types';
import type { GameSettings as Settings } from '../game/settings';

export type Selection =
  | { kind: 'prime'; id: 'prime' }
  | { kind: 'branch'; id: string }
  | { kind: 'event'; id: string }
  | null;

export interface RendererOptions {
  getState: () => GameState | null;
  getSelection: () => Selection;
  onSelect: (selection: Selection) => void;
  getSettings: () => Settings;
  onFps?: (fps: number) => void;
}

export function getBranchColor(branch: Branch, stats?: BranchStats): string {
  const type = BRANCH_TYPES[branch.typeId];
  if (branch.contained) return '#7f8ea8';
  if (branch.anomalySeverity >= 2 || (stats && stats.stability < 30)) return '#ff4d4d';
  if (branch.anomalySeverity === 1 || (stats && stats.stability < 55)) return '#ff9b4a';
  if (stats && stats.boosted) return '#fff2c2';
  return type.color;
}

function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PRIME_RADIUS = 1200;

/** Simple Canvas 2D timeline renderer: Prime line, milestones, branches, pan and zoom. */
export class TimelineRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private options: RendererOptions;
  private raf = 0;
  private last = 0;
  private width = 800;
  private height = 500;
  private dpr = 1;
  private camX = 0;
  private camY = 0;
  private zoom = 0.75;
  private targetX = 0;
  private targetY = 0;
  private targetZoom = 0.75;
  private dragging = false;
  private pointerId: number | null = null;
  private downX = 0;
  private downY = 0;
  private lastX = 0;
  private lastY = 0;
  private moved = false;
  private stars: Array<{ x: number; y: number; r: number; a: number }> = [];
  private fpsFrames = 0;
  private fpsTime = 0;
  private resizeObserver: ResizeObserver | null = null;
  private onResize = (): void => this.resize();
  private onPointerDown = (e: PointerEvent): void => this.handlePointerDown(e);
  private onPointerMove = (e: PointerEvent): void => this.handlePointerMove(e);
  private onPointerUp = (e: PointerEvent): void => this.handlePointerUp(e);
  private onWheel = (e: WheelEvent): void => this.handleWheel(e);

  constructor(canvas: HTMLCanvasElement, options: RendererOptions) {
    this.canvas = canvas;
    this.options = options;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not available.');
    this.ctx = ctx;
    const rnd = seededRandom(4242);
    this.stars = Array.from({ length: 130 }, () => ({
      x: rnd(),
      y: rnd(),
      r: 0.4 + rnd() * 1.3,
      a: 0.15 + rnd() * 0.45,
    }));
    this.resize();
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerUp);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('resize', this.onResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(this.onResize);
      this.resizeObserver.observe(canvas);
    }
    this.raf = requestAnimationFrame(this.frame);
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointercancel', this.onPointerUp);
    this.canvas.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('resize', this.onResize);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
  }

  resetView(immediate = false): void {
    this.targetX = 0;
    this.targetY = 0;
    this.targetZoom = 0.75;
    if (immediate) {
      this.camX = this.targetX;
      this.camY = this.targetY;
      this.zoom = this.targetZoom;
    }
  }

  focusBranch(branchId: string): void {
    const state = this.options.getState();
    const branch = state?.branches.find((b) => b.id === branchId);
    if (!branch) return;
    this.targetX = branch.endX;
    this.targetY = branch.endY;
    this.targetZoom = Math.max(0.9, this.targetZoom);
  }

  focusEvent(eventId: string): void {
    const event = HISTORY_EVENTS.find((e) => e.id === eventId);
    if (!event) return;
    this.targetX = (event.position * 2 - 1) * PRIME_RADIUS;
    this.targetY = 0;
    this.targetZoom = Math.max(0.9, this.targetZoom);
  }

  zoomBy(factor: number): void {
    this.targetZoom = Math.min(2.2, Math.max(0.25, this.targetZoom * factor));
  }

  private resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(1, rect.width || this.canvas.clientWidth || 800);
    this.height = Math.max(1, rect.height || this.canvas.clientHeight || 500);
    const quality = this.options.getSettings().quality;
    const cap = quality === 'low' ? 1 : quality === 'medium' ? 1.5 : 2;
    this.dpr = Math.min(window.devicePixelRatio || 1, cap);
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
  }

  private toScreen(x: number, y: number): { x: number; y: number } {
    return {
      x: this.width / 2 + (x - this.camX) * this.zoom,
      y: this.height / 2 + (y - this.camY) * this.zoom,
    };
  }

  private screenToWorld(sx: number, sy: number): { x: number; y: number } {
    return {
      x: this.camX + (sx - this.width / 2) / this.zoom,
      y: this.camY + (sy - this.height / 2) / this.zoom,
    };
  }

  private frame = (now: number): void => {
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.fpsFrames += 1;
    this.fpsTime += dt;
    if (this.fpsTime >= 0.5) {
      this.options.onFps?.(Math.round(this.fpsFrames / this.fpsTime));
      this.fpsFrames = 0;
      this.fpsTime = 0;
    }
    const settings = this.options.getSettings();
    const smooth = settings.reduceMotion ? 1 : 1 - Math.exp(-dt * 7);
    this.camX += (this.targetX - this.camX) * smooth;
    this.camY += (this.targetY - this.camY) * smooth;
    this.zoom += (this.targetZoom - this.zoom) * smooth;
    this.draw(now, settings);
    this.raf = requestAnimationFrame(this.frame);
  };

  private draw(now: number, settings: Settings): void {
    const ctx = this.ctx;
    const state = this.options.getState();
    const selection = this.options.getSelection();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    // Deep-space background with soft central glow.
    const grad = ctx.createRadialGradient(this.width * 0.5, this.height * 0.5, 20, this.width * 0.5, this.height * 0.5, Math.max(this.width, this.height) * 0.75);
    grad.addColorStop(0, '#0c1a35');
    grad.addColorStop(0.6, '#060d1c');
    grad.addColorStop(1, '#03060e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.width, this.height);

    // Slow star field.
    ctx.save();
    const drift = settings.reduceMotion ? 0 : (now / 1000) * 0.8;
    for (const star of this.stars) {
      const sx = ((star.x * this.width + drift * this.zoom) % this.width + this.width) % this.width;
      const sy = star.y * this.height;
      ctx.globalAlpha = star.a;
      ctx.fillStyle = '#cfe4ff';
      ctx.beginPath();
      ctx.arc(sx, sy, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    if (!state) return;
    const load = getLoadInfo(state);
    const pulse = settings.reduceMotion ? 1 : 0.75 + 0.25 * Math.sin(now / 420);

    // Prime line.
    const left = this.toScreen(-PRIME_RADIUS, 0);
    const right = this.toScreen(PRIME_RADIUS, 0);
    const primeSelected = selection?.kind === 'prime';
    ctx.save();
    const lineGrad = ctx.createLinearGradient(left.x, 0, right.x, 0);
    lineGrad.addColorStop(0, 'rgba(246,196,83,0.1)');
    lineGrad.addColorStop(0.15, 'rgba(246,196,83,0.85)');
    lineGrad.addColorStop(0.85, 'rgba(246,196,83,0.85)');
    lineGrad.addColorStop(1, 'rgba(246,196,83,0.1)');
    ctx.strokeStyle = lineGrad;
    ctx.lineWidth = primeSelected ? 4 : 2.5;
    if (primeSelected) {
      ctx.shadowColor = '#f6c453';
      ctx.shadowBlur = 18;
    }
    ctx.beginPath();
    ctx.moveTo(left.x, left.y);
    ctx.lineTo(right.x, right.y);
    ctx.stroke();
    ctx.restore();

    // Milestones.
    for (const event of HISTORY_EVENTS) {
      const x = (event.position * 2 - 1) * PRIME_RADIUS;
      const p = this.toScreen(x, 0);
      const locked = state.era < event.era;
      const selected = selection?.kind === 'event' && selection.id === event.id;
      ctx.beginPath();
      ctx.arc(p.x, p.y, selected ? 7 : locked ? 3.5 : 5, 0, Math.PI * 2);
      ctx.fillStyle = locked ? '#40506a' : ERA_BY_ID[event.era].color;
      ctx.fill();
      if (selected) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      if (this.zoom > 0.42 || selected) {
        ctx.fillStyle = locked ? 'rgba(130,150,180,0.5)' : 'rgba(220,235,255,0.82)';
        ctx.font = `${Math.max(9, Math.round(10 * Math.min(1.25, this.zoom + 0.25)))}px "Share Tech Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.fillText(locked ? `${event.title} · locked` : event.title, p.x, p.y - 13);
      }
    }

    // Branches.
    for (const branch of state.branches) {
      const event = HISTORY_EVENTS.find((e) => e.id === branch.originEventId);
      const originX = event ? (event.position * 2 - 1) * PRIME_RADIUS : 0;
      const origin = this.toScreen(originX, 0);
      const end = this.toScreen(branch.endX, branch.endY);
      const stats = getBranchStats(state, branch, load);
      const color = getBranchColor(branch, stats);
      const selected = selection?.kind === 'branch' && selection.id === branch.id;
      const controlX = origin.x + (end.x - origin.x) * 0.45;
      const controlY = end.y;

      ctx.save();
      ctx.strokeStyle = color;
      ctx.globalAlpha = branch.contained ? 0.55 : 0.9;
      ctx.lineWidth = Math.max(1.4, (selected ? 4 : 2.4) * Math.min(1.4, this.zoom + 0.4));
      if (branch.contained) ctx.setLineDash([5, 5]);
      if (settings.quality !== 'low') {
        ctx.shadowColor = color;
        ctx.shadowBlur = selected ? 16 : branch.anomalySeverity > 0 ? 12 * pulse : 6;
      }
      ctx.beginPath();
      ctx.moveTo(origin.x, origin.y);
      ctx.quadraticCurveTo(controlX, controlY, end.x, end.y);
      ctx.stroke();
      ctx.restore();

      // End node.
      ctx.beginPath();
      ctx.arc(end.x, end.y, selected ? 6.5 : 4.5, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      if (selected) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      // Anomaly ring.
      if (branch.anomalySeverity > 0) {
        ctx.save();
        ctx.strokeStyle = branch.anomalySeverity >= 2 ? '#ff4d4d' : '#ff9b4a';
        ctx.lineWidth = 2;
        ctx.globalAlpha = pulse;
        ctx.beginPath();
        ctx.arc(end.x, end.y, 10 + branch.anomalySeverity * 2 + pulse * 2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      // Boost ring.
      if (stats.boosted) {
        ctx.strokeStyle = 'rgba(255,242,194,0.75)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(end.x, end.y, 8, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Label.
      if (this.zoom > 0.35 || selected) {
        ctx.textAlign = 'center';
        ctx.font = `${Math.max(9, Math.round(10.5 * Math.min(1.3, this.zoom + 0.3)))}px Rajdhani, sans-serif`;
        ctx.fillStyle = selected ? '#ffffff' : '#d6e4f7';
        const label = branch.contained ? `${branch.name} (isolated)` : branch.name;
        const ly = end.y + (branch.endY >= 0 ? 20 : -14);
        ctx.fillText(label, end.x, ly, 170);
        ctx.font = '9.5px "Share Tech Mono", monospace';
        ctx.fillStyle = color;
        ctx.fillText(`${Math.round(branch.stability)}%${branch.anomalySeverity ? ` · A${branch.anomalySeverity}` : ''}`, end.x, ly + 12, 120);
      }
    }
  }

  private eventAt(sx: number, sy: number): string | null {
    let best: string | null = null;
    let bestDist = 16;
    for (const event of HISTORY_EVENTS) {
      const x = (event.position * 2 - 1) * PRIME_RADIUS;
      const p = this.toScreen(x, 0);
      const d = Math.hypot(p.x - sx, p.y - sy);
      if (d < bestDist) {
        best = event.id;
        bestDist = d;
      }
    }
    return best;
  }

  private branchAt(sx: number, sy: number): string | null {
    const state = this.options.getState();
    if (!state) return null;
    let best: string | null = null;
    let bestDist = 26;
    for (const branch of state.branches) {
      const p = this.toScreen(branch.endX, branch.endY);
      const d = Math.hypot(p.x - sx, p.y - sy);
      if (d < bestDist) {
        best = branch.id;
        bestDist = d;
      }
    }
    return best;
  }

  private handlePointerDown(e: PointerEvent): void {
    if (e.button !== 0) return;
    this.dragging = true;
    this.pointerId = e.pointerId;
    this.moved = false;
    this.downX = e.clientX;
    this.downY = e.clientY;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.canvas.setPointerCapture?.(e.pointerId);
    this.canvas.style.cursor = 'grabbing';
  }

  private handlePointerMove(e: PointerEvent): void {
    if (this.dragging && e.pointerId === this.pointerId) {
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      if (Math.hypot(e.clientX - this.downX, e.clientY - this.downY) > 5) this.moved = true;
      if (this.moved) {
        this.camX -= dx / this.zoom;
        this.camY -= dy / this.zoom;
        this.targetX = this.camX;
        this.targetY = this.camY;
      }
      return;
    }
    const rect = this.canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const hit = this.branchAt(sx, sy) || this.eventAt(sx, sy) || Math.abs(sy - this.toScreen(0, 0).y) < 12;
    this.canvas.style.cursor = hit ? 'pointer' : 'grab';
  }

  private handlePointerUp(e: PointerEvent): void {
    if (!this.dragging || e.pointerId !== this.pointerId) return;
    this.dragging = false;
    this.pointerId = null;
    this.canvas.style.cursor = 'grab';
    if (this.moved) return;
    const rect = this.canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const branchId = this.branchAt(sx, sy);
    if (branchId) {
      this.options.onSelect({ kind: 'branch', id: branchId });
      return;
    }
    const eventId = this.eventAt(sx, sy);
    if (eventId) {
      this.options.onSelect({ kind: 'event', id: eventId });
      return;
    }
    if (Math.abs(sy - this.toScreen(0, 0).y) < 14) {
      this.options.onSelect({ kind: 'prime', id: 'prime' });
      return;
    }
    this.options.onSelect(null);
  }

  private handleWheel(e: WheelEvent): void {
    e.preventDefault();
    const rect = this.canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const before = this.screenToWorld(sx, sy);
    const factor = Math.exp(-e.deltaY * 0.0012);
    this.targetZoom = Math.min(2.2, Math.max(0.25, this.targetZoom * factor));
    const after = this.screenToWorld(sx, sy);
    this.targetX += before.x - after.x;
    this.targetY += before.y - after.y;
  }
}
