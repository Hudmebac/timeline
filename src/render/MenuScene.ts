import type { GameSettings } from '../game/settings';

interface Star {
  x: number;
  y: number;
  r: number;
  phase: number;
  color: string;
  speed: number;
}

interface MenuBranch {
  originU: number; // 0..1 along the timeline
  side: 1 | -1;
  spreadX: number;
  spreadY: number;
  color: string;
  period: number;
  offset: number;
  hold: number;
  seed: number;
  tier: number;
}

function rngFactory(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Cinematic main-menu scene: a vast golden Prime Continuum in deep space with
 * branches that grow, pulse and vanish. Purely presentational; it never touches
 * the simulation state.
 */
export class MenuSceneRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private getSettings: () => GameSettings;
  private raf = 0;
  private last = 0;
  private t = 0;
  private stars: Star[] = [];
  private branches: MenuBranch[] = [];
  private resizeObserver: ResizeObserver | null = null;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private destroyed = false;
  private glowCache = new Map<string, HTMLCanvasElement>();

  constructor(canvas: HTMLCanvasElement, getSettings: () => GameSettings) {
    this.canvas = canvas;
    this.getSettings = getSettings;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D context is not available.');
    this.ctx = ctx;
    this.generate();
    this.resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => this.resize()) : null;
    this.resizeObserver?.observe(canvas);
    window.addEventListener('resize', this.resize);
    this.resize();
    this.raf = requestAnimationFrame(this.frame);
  }

  private generate(): void {
    const rnd = rngFactory(0x7e11c0de);
    const palette = ['#ffffff', '#ffe6b0', '#c7dcff', '#f6c453', '#9bb6ff'];
    for (let i = 0; i < 240; i += 1) {
      this.stars.push({
        x: rnd(),
        y: rnd(),
        r: 0.35 + rnd() * 1.6,
        phase: rnd() * 6.28,
        color: palette[Math.floor(rnd() * palette.length)],
        speed: 0.3 + rnd() * 1.2,
      });
    }
    const colors = ['#5ce1e6', '#6ff08a', '#5ce1e6', '#b58cff', '#5ce1e6', '#ffb35c', '#6ff08a', '#5ce1e6', '#b58cff', '#ff7a59', '#fff2c2', '#5ce1e6'];
    const originChoices = [0.13, 0.2, 0.27, 0.34, 0.41, 0.47, 0.53, 0.59, 0.65, 0.71, 0.79, 0.86];
    for (let i = 0; i < 12; i += 1) {
      this.branches.push({
        originU: originChoices[i] + (rnd() - 0.5) * 0.03,
        side: i % 2 === 0 ? -1 : 1,
        spreadX: 70 + rnd() * 120,
        spreadY: 80 + rnd() * 120,
        color: colors[i],
        period: 13 + rnd() * 9,
        offset: rnd() * 22,
        hold: 0.35 + rnd() * 0.22,
        seed: rnd() * 100,
        tier: 1 + Math.floor(rnd() * 3),
      });
    }
  }

  private resize = (): void => {
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(1, Math.floor(rect.width));
    this.height = Math.max(1, Math.floor(rect.height));
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.max(1, Math.floor(this.width * this.dpr));
    this.canvas.height = Math.max(1, Math.floor(this.height * this.dpr));
  };

  destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.resizeObserver?.disconnect();
    window.removeEventListener('resize', this.resize);
  }

  private glow(color: string): HTMLCanvasElement {
    const cached = this.glowCache.get(color);
    if (cached) return cached;
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const g = c.getContext('2d');
    if (g) {
      let h = color.replace('#', '');
      if (h.length === 3) h = h.split('').map((x) => x + x).join('');
      const n = parseInt(h, 16);
      const r = (n >> 16) & 255;
      const gr = (n >> 8) & 255;
      const b = n & 255;
      const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0, 'rgba(255,255,255,0.95)');
      grad.addColorStop(0.18, `rgba(${r},${gr},${b},0.82)`);
      grad.addColorStop(0.45, `rgba(${r},${gr},${b},0.24)`);
      grad.addColorStop(1, `rgba(${r},${gr},${b},0)`);
      g.fillStyle = grad;
      g.fillRect(0, 0, 64, 64);
    }
    this.glowCache.set(color, c);
    return c;
  }

  private frame = (now: number): void => {
    if (this.destroyed) return;
    const dt = Math.min(0.05, this.last > 0 ? (now - this.last) / 1000 : 0.016);
    this.last = now;
    const settings = this.getSettings();
    const motion = settings.reduceMotion ? 0.2 : 1;
    this.t += dt * motion;
    this.draw(settings);
    this.raf = requestAnimationFrame(this.frame);
  };

  private draw(settings: GameSettings): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    if (w <= 1 || h <= 1) return;
    const t = this.t;
    const quality = settings.quality;
    const motion = settings.reduceMotion ? 0.2 : 1;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;

    // Deep navy / black background
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#02040c');
    bg.addColorStop(0.45, '#050b1c');
    bg.addColorStop(0.7, '#040814');
    bg.addColorStop(1, '#010207');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle camera sway
    const swayX = Math.sin(t * 0.07) * 22 * motion + Math.sin(t * 0.031 + 1.3) * 10 * motion;
    const swayY = Math.cos(t * 0.05) * 9 * motion;

    // Prime line geometry: sits below centre so the logo owns the upper-middle.
    const primeY = h * (w < 760 ? 0.69 : 0.62) + swayY;
    const leftX = -60 + swayX * 0.35;
    const rightX = w + 60 + swayX * 0.35;

    // Nebula clouds
    ctx.globalCompositeOperation = 'lighter';
    const nebula1 = ctx.createRadialGradient(w * 0.22 + swayX, h * 0.42, 0, w * 0.22 + swayX, h * 0.42, w * 0.45);
    nebula1.addColorStop(0, 'rgba(46,72,160,0.16)');
    nebula1.addColorStop(0.6, 'rgba(28,40,96,0.06)');
    nebula1.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = nebula1;
    ctx.fillRect(0, 0, w, h);
    const nebula2 = ctx.createRadialGradient(w * 0.82 - swayX, h * 0.35, 0, w * 0.82 - swayX, h * 0.35, w * 0.38);
    nebula2.addColorStop(0, 'rgba(120,84,28,0.12)');
    nebula2.addColorStop(0.55, 'rgba(60,44,22,0.05)');
    nebula2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = nebula2;
    ctx.fillRect(0, 0, w, h);

    // Stars
    const starCount = quality === 'low' ? 80 : quality === 'medium' ? 150 : 230;
    for (let i = 0; i < starCount && i < this.stars.length; i += 1) {
      const s = this.stars[i];
      const sx = ((((s.x + swayX * 0.0006 * (0.4 + s.r)) % 1) + 1) % 1) * w;
      const sy = ((((s.y + swayY * 0.0008) % 1) + 1) % 1) * h;
      const twinkle = 0.55 + 0.45 * Math.sin(t * s.speed + s.phase);
      ctx.globalAlpha = 0.25 + twinkle * 0.55;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Faint observatory rings behind timeline
    ctx.strokeStyle = 'rgba(246,196,83,0.035)';
    ctx.lineWidth = 1;
    for (const r of [0.24, 0.38, 0.52]) {
      ctx.beginPath();
      ctx.ellipse(w * 0.5 + swayX * 0.4, primeY, w * r, w * r * 0.2, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // ── Branches ────────────────────────────────────────────────────────────
    for (const b of this.branches) {
      const phase = ((t + b.offset) % b.period) / b.period;
      const growEnd = b.hold * 0.55;
      const vanishStart = b.hold;
      let grow = 0;
      let alpha = 1;
      if (phase < growEnd) {
        const k = phase / growEnd;
        grow = 1 - Math.pow(1 - k, 3);
        alpha = Math.min(1, k * 3);
      } else if (phase < vanishStart) {
        grow = 1;
        alpha = 1;
      } else {
        const k = (phase - vanishStart) / (1 - vanishStart);
        grow = 1;
        alpha = Math.max(0, 1 - k * k);
      }
      if (alpha <= 0.01 || grow <= 0.01) continue;

      const originX = leftX + (rightX - leftX) * b.originU;
      const scale = w / 1400;
      const spreadX = b.spreadX * scale * 1.5;
      const spreadY = b.spreadY * scale * 1.25;
      const endX = originX + spreadX;
      const endY = primeY + b.side * spreadY;
      const p1x = originX + spreadX * 0.3;
      const p1y = primeY + b.side * spreadY * 0.05;
      const p2x = originX + spreadX * 0.72;
      const p2y = primeY + b.side * spreadY * 0.48;

      const partialEnd = (u: number) => {
        const v = 1 - u;
        return {
          x: v * v * v * originX + 3 * v * v * u * p1x + 3 * v * u * u * p2x + u * u * u * endX,
          y: v * v * v * primeY + 3 * v * v * u * p1y + 3 * v * u * u * p2y + u * u * u * endY,
        };
      };
      // Control point for a curve truncated at parameter `grow`: de Casteljau split.
      const ee = partialEnd(grow);
      // Approximate partial curve with bezier using scaled handles (visually smooth).
      const hx1 = originX + (p1x - originX) * grow;
      const hy1 = primeY + (p1y - primeY) * grow;
      const hx2 = originX + (p2x - originX) * grow;
      const hy2 = primeY + (p2y - primeY) * grow;

      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 7;
      ctx.globalAlpha = alpha * 0.08;
      ctx.beginPath();
      ctx.moveTo(originX, primeY);
      ctx.bezierCurveTo(hx1, hy1, hx2, hy2, ee.x, ee.y);
      ctx.stroke();
      ctx.globalAlpha = alpha * 0.85;
      const grad = ctx.createLinearGradient(originX, primeY, ee.x, ee.y);
      grad.addColorStop(0, 'rgba(246,196,83,0.55)');
      grad.addColorStop(0.25, b.color);
      grad.addColorStop(1, b.color);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.6 + b.tier * 0.4;
      ctx.beginPath();
      ctx.moveTo(originX, primeY);
      ctx.bezierCurveTo(hx1, hy1, hx2, hy2, ee.x, ee.y);
      ctx.stroke();

      // Energy packet along the growing branch
      const u = (t * (0.11 + b.tier * 0.015) + b.seed) % 1;
      if (u <= grow) {
        const p = partialEnd(u);
        const sprite = this.glow(b.color);
        const rr = 12 + b.tier * 2;
        ctx.globalAlpha = alpha * 0.85;
        ctx.drawImage(sprite, p.x - rr, p.y - rr, rr * 2, rr * 2);
      }

      // Endpoint node
      if (grow > 0.35) {
        const sprite = this.glow(b.color);
        const rr = 22 + b.tier * 5;
        ctx.globalAlpha = alpha;
        ctx.drawImage(sprite, ee.x - rr, ee.y - rr, rr * 2, rr * 2);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ee.x, ee.y, 2.2 + b.tier * 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = b.color;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(ee.x, ee.y, 6 + Math.sin(t * 3 + b.seed) * 1.2, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // ── Prime Continuum ─────────────────────────────────────────────────────
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    const drawPrimeLayer = (width: number, color: string) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (let x = leftX; x <= rightX; x += 24) {
        const u = (x - leftX) / (rightX - leftX);
        const y = primeY + Math.sin(u * 6.2 + t * 0.35) * 4 + Math.sin(u * 13 + t * 0.2) * 1.5;
        if (x === leftX) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    };
    drawPrimeLayer(64, 'rgba(246,196,83,0.035)');
    drawPrimeLayer(30, 'rgba(246,196,83,0.07)');
    drawPrimeLayer(12, 'rgba(246,196,83,0.16)');

    const coreGrad = ctx.createLinearGradient(leftX, 0, rightX, 0);
    coreGrad.addColorStop(0, 'rgba(246,196,83,0)');
    coreGrad.addColorStop(0.08, 'rgba(246,196,83,0.6)');
    coreGrad.addColorStop(0.35, '#ffd978');
    coreGrad.addColorStop(0.5, '#fff6dc');
    coreGrad.addColorStop(0.65, '#ffd978');
    coreGrad.addColorStop(0.92, 'rgba(246,196,83,0.6)');
    coreGrad.addColorStop(1, 'rgba(246,196,83,0)');
    ctx.strokeStyle = coreGrad;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    for (let x = leftX; x <= rightX; x += 16) {
      const u = (x - leftX) / (rightX - leftX);
      const y = primeY + Math.sin(u * 6.2 + t * 0.35) * 4 + Math.sin(u * 13 + t * 0.2) * 1.5;
      if (x === leftX) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Flowing strands
    for (let s = 0; s < 3; s += 1) {
      ctx.strokeStyle = `rgba(246,196,83,${0.28 - s * 0.07})`;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (let x = leftX; x <= rightX; x += 18) {
        const u = (x - leftX) / (rightX - leftX);
        const y =
          primeY +
          Math.sin(u * 6.2 + t * 0.35) * 4 +
          Math.sin(u * 17 + t * (0.6 + s * 0.15) + s * 2.1) * (8 + s * 5);
        if (x === leftX) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Particles along the Prime line
    const pCount = quality === 'low' ? 26 : quality === 'medium' ? 50 : 78;
    for (let i = 0; i < pCount; i += 1) {
      const seed = i * 0.6180339887;
      const u = (((seed + t * (0.012 + (i % 7) * 0.0028)) % 1) + 1) % 1;
      const x = leftX + u * (rightX - leftX);
      const y = primeY + Math.sin(u * 6.2 + t * 0.35) * 4 + Math.sin(x * 0.012 + t * 0.8 + i) * 7;
      const sprite = this.glow(i % 3 === 0 ? '#fff6dc' : '#ffd978');
      const rr = 6 + (i % 5) * 2;
      ctx.globalAlpha = 0.4 + 0.4 * Math.sin(t * 1.2 + i);
      ctx.drawImage(sprite, x - rr, y - rr, rr * 2, rr * 2);
    }
    ctx.globalAlpha = 1;

    // Event nodes along the Prime line
    if (quality !== 'low') {
      for (let i = 0; i < 26; i += 1) {
        const u = 0.06 + i * 0.035;
        const x = leftX + u * (rightX - leftX);
        const y = primeY + Math.sin(u * 6.2 + t * 0.35) * 4 + Math.sin(u * 13 + t * 0.2) * 1.5;
        const major = i % 5 === 0;
        ctx.globalCompositeOperation = 'lighter';
        const sprite = this.glow('#ffd978');
        const rr = major ? 16 : 9;
        ctx.globalAlpha = major ? 0.65 : 0.35;
        ctx.drawImage(sprite, x - rr, y - rr, rr * 2, rr * 2);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.fillStyle = major ? '#fff6dc' : 'rgba(255,230,170,0.75)';
        ctx.beginPath();
        ctx.arc(x, y, major ? 2.4 : 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Vignette
    ctx.globalCompositeOperation = 'source-over';
    const vignette = ctx.createRadialGradient(w / 2, h * 0.48, Math.min(w, h) * 0.25, w / 2, h * 0.48, Math.max(w, h) * 0.78);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(0.75, 'rgba(0,0,0,0.26)');
    vignette.addColorStop(1, 'rgba(0,0,0,0.72)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, w, h);

    // Drifting celestial motes
    ctx.globalCompositeOperation = 'lighter';
    const moteCount = quality === 'low' ? 10 : 24;
    for (let i = 0; i < moteCount; i += 1) {
      const bx = (i * 0.379) % 1;
      const by = (i * 0.617) % 1;
      const x = (((bx + t * 0.004 * (1 + (i % 4) * 0.4)) % 1) + 1) % 1 * w;
      const y = (by + Math.sin(t * 0.14 + i) * 0.02 + 1) % 1 * h;
      const sprite = this.glow(i % 4 === 0 ? '#ffe6b0' : '#9bb6ff');
      const rr = 7 + (i % 5) * 3;
      ctx.globalAlpha = 0.16 + 0.12 * Math.sin(t * 0.4 + i * 1.7);
      ctx.drawImage(sprite, x - rr, y - rr, rr * 2, rr * 2);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    void clamp;
  }
}
