import type { AmbientSettings } from '../../types/ambient';
import type { AudioFrame } from '../../types/audio';
import { BeatClock } from './beatClock';

export type LevelFrame = Pick<AudioFrame, 'bass' | 'mid' | 'treble' | 'volume' | 'beat'>;
export type Levels = LevelFrame;

export const ZERO_LEVELS: Levels = { bass: 0, mid: 0, treble: 0, volume: 0, beat: 0 };

const MAX_PARTICLES = 220;
const MAX_RINGS = 8;
const FIRE = ['#ff3d00', '#ff9100', '#ffe57f'];
const TWO_PI = Math.PI * 2;
const clamp01 = (v: number) => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));

/**
 * Applies sensitivity, per-band response and smoothing to analysed audio.
 * `frame` null (no audio) lets levels fall back to zero.
 */
export function shapeLevels(frame: LevelFrame | null, s: AmbientSettings, prev: Levels, dt: number): Levels {
  const target: Levels = frame
    ? {
        bass: clamp01(frame.bass * s.bassResponse * s.sensitivity),
        mid: clamp01(frame.mid * s.midResponse * s.sensitivity),
        treble: clamp01(frame.treble * s.trebleResponse * s.sensitivity),
        volume: clamp01(frame.volume * s.sensitivity),
        beat: clamp01(frame.beat * s.sensitivity),
      }
    : ZERO_LEVELS;
  const steps = Math.max(0, dt) * 60;
  const fall = Math.pow(s.smoothing, steps);
  const rise = Math.pow(s.smoothing * 0.4, steps);
  const mix = (p: number, t: number) => {
    const a = t > p ? rise : fall;
    return p * a + t * (1 - a);
  };
  return {
    bass: mix(prev.bass, target.bass),
    mid: mix(prev.mid, target.mid),
    treble: mix(prev.treble, target.treble),
    volume: mix(prev.volume, target.volume),
    beat: mix(prev.beat, target.beat),
  };
}

/** "#rrggbb" to "rgba(r,g,b,a)". Invalid input becomes white. */
export function hexToRgba(hex: string, alpha: number): string {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  const [r, g, b] = m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [255, 255, 255];
  return `rgba(${r},${g},${b},${clamp01(alpha).toFixed(3)})`;
}

/** Synthetic 120 BPM signal for the dashboard preview when no audio is captured. */
export function demoLevels(t: number): Levels {
  const kick = Math.exp(-((t * 2) % 1) * 6);
  return {
    bass: 0.2 + 0.7 * kick,
    mid: 0.35 + 0.2 * Math.sin(t * 1.3) ** 2,
    treble: 0.2 + 0.25 * Math.abs(Math.sin(t * 3.1) * Math.sin(t * 0.7)),
    volume: 0.45 + 0.3 * kick,
    beat: kick > 0.6 ? kick : kick * 0.3,
  };
}

interface Particle { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; color: number }
interface Ring { r: number; a: number; color: number }

/** Draws the five lighting modes. One instance per canvas. */
export class AmbientRenderer {
  private levels: Levels = { ...ZERO_LEVELS };
  private time = 0;
  private prevBeat = 0;
  private prevRaw = 0;
  private wait = 0;
  private clock = new BeatClock();
  private hits = 0;
  private scene = 0;
  private left = 8;
  private seed = 0;
  private heads = Array.from({ length: 8 }, () => ({ angle: Math.PI / 2, target: Math.PI / 2, moved: false }));
  private flash = 0;
  private fire = 0;
  private spawnAcc = 0;
  private lastMode: string | null = null;
  private particles: Particle[] = [];
  private rings: Ring[] = [];

  /**
   * Clears the canvas and draws one frame. `scale` is canvas pixels per CSS
   * pixel. Returns false when there was nothing to draw (silence), so the
   * caller can idle.
   */
  draw(ctx: CanvasRenderingContext2D, w: number, h: number, scale: number, frame: LevelFrame | null, s: AmbientSettings, dt: number): boolean {
    const step = Math.min(0.1, Math.max(0, dt));
    if (this.lastMode !== s.mode) {
      this.particles = [];
      this.rings = [];
      this.clock = new BeatClock();
      this.lastMode = s.mode;
    }
    this.levels = shapeLevels(frame, s, this.levels, step);
    this.time += step * s.speed;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, w, h);

    const L = this.levels;
    const energy = Math.max(L.volume, L.bass, L.mid, L.treble);
    if (energy < 0.02 && this.particles.length === 0 && this.rings.length === 0) {
      this.prevBeat = 0;
      // Time still passes in silence, so the last song's tempo is forgotten.
      this.clock.tick(dt, false, 0);
      return false;
    }
    switch (s.mode) {
      case 'aurora': this.aurora(ctx, w, h, s, L); break;
      case 'edge': this.edge(ctx, w, h, scale, s, L); break;
      case 'pulse': this.pulse(ctx, w, h, scale, s, L, step); break;
      case 'particles': this.flow(ctx, w, h, scale, s, L, step); break;
      case 'screen': this.screen(ctx, w, h, s, L); break;
      case 'album': this.aurora(ctx, w, h, s, L); break;
      case 'concert': this.concert(ctx, w, h, scale, s, frame, step); break;
    }
    ctx.globalCompositeOperation = 'source-over';
    return true;
  }

  private aurora(ctx: CanvasRenderingContext2D, w: number, h: number, s: AmbientSettings, L: Levels) {
    const i = s.intensity / 100;
    const g = s.glow / 100;
    const dim = Math.min(w, h);
    const colors = [s.primary, s.secondary, s.accent, s.primary, s.secondary];
    const levels = [L.bass, L.mid, L.treble, L.volume, L.mid];
    ctx.globalCompositeOperation = 'lighter';
    for (let n = 0; n < 5; n++) {
      const x = w * (0.5 + 0.42 * Math.sin(this.time * 0.31 + n * 1.7));
      const y = h * (0.5 + 0.36 * Math.sin(this.time * 0.23 + n * 2.3));
      const r = dim * (0.3 + 0.1 * g + 0.35 * levels[n] * (0.4 + g));
      const a = i * (0.12 + 0.7 * levels[n] + 0.25 * L.beat);
      const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, hexToRgba(colors[n], a));
      grad.addColorStop(1, hexToRgba(colors[n], 0));
      ctx.fillStyle = grad;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }

  private edge(ctx: CanvasRenderingContext2D, w: number, h: number, scale: number, s: AmbientSettings, L: Levels) {
    const i = s.intensity / 100;
    const g = s.glow / 100;
    const max = Math.min(w, h) * 0.45;
    const base = s.edgeWidth * scale * (0.35 + 0.4 * g);
    const thickness = (lvl: number) => Math.min(max, base * (0.4 + 1.1 * lvl + 0.6 * L.beat));
    const alpha = i * (0.35 + 0.65 * Math.max(L.bass, L.beat));
    ctx.globalCompositeOperation = 'lighter';

    const strip = (x: number, y: number, rw: number, rh: number, gx0: number, gy0: number, gx1: number, gy1: number, color: string) => {
      const grad = ctx.createLinearGradient(gx0, gy0, gx1, gy1);
      grad.addColorStop(0, hexToRgba(color, alpha));
      grad.addColorStop(1, hexToRgba(color, 0));
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, rw, rh);
    };
    const top = thickness(L.treble + 0.2);
    const bottom = thickness(L.bass);
    const side = thickness(L.mid);
    strip(0, 0, w, top, 0, 0, 0, top, s.primary);
    strip(0, h - bottom, w, bottom, 0, h, 0, h - bottom, s.secondary);
    strip(0, 0, side, h, 0, 0, side, 0, s.accent);
    strip(w - side, 0, side, h, w, 0, w - side, 0, s.accent);
  }

  private pulse(ctx: CanvasRenderingContext2D, w: number, h: number, scale: number, s: AmbientSettings, L: Levels, dt: number) {
    const i = s.intensity / 100;
    const g = s.glow / 100;
    const dim = Math.min(w, h);
    const cx = w / 2;
    const cy = h / 2;
    const colors = [s.primary, s.secondary, s.accent];

    if (L.beat > 0.55 && this.prevBeat <= 0.55 && this.rings.length < MAX_RINGS) {
      this.rings.push({ r: dim * 0.08, a: 0.55 + 0.45 * L.beat, color: this.rings.length % 3 });
    }
    this.prevBeat = L.beat;

    ctx.globalCompositeOperation = 'lighter';
    const cr = dim * (0.18 + 0.3 * L.bass * (0.5 + g));
    const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, cr);
    core.addColorStop(0, hexToRgba(s.primary, i * (0.15 + 0.7 * L.bass)));
    core.addColorStop(1, hexToRgba(s.primary, 0));
    ctx.fillStyle = core;
    ctx.fillRect(cx - cr, cy - cr, cr * 2, cr * 2);

    const maxR = Math.hypot(w, h) / 2;
    this.rings = this.rings.filter((ring) => {
      ring.r += dim * 0.6 * dt * s.speed;
      ring.a *= Math.pow(0.45, dt * s.speed);
      if (ring.a < 0.02 || ring.r > maxR) return false;
      const width = (6 + 30 * g) * scale;
      ctx.beginPath();
      ctx.arc(cx, cy, ring.r, 0, TWO_PI);
      ctx.lineWidth = width * 3;
      ctx.strokeStyle = hexToRgba(colors[ring.color], ring.a * i * 0.25);
      ctx.stroke();
      ctx.lineWidth = width;
      ctx.strokeStyle = hexToRgba(colors[ring.color], ring.a * i);
      ctx.stroke();
      return true;
    });
  }

  private flow(ctx: CanvasRenderingContext2D, w: number, h: number, scale: number, s: AmbientSettings, L: Levels, dt: number) {
    const i = s.intensity / 100;
    const g = s.glow / 100;
    const colors = [s.primary, s.secondary, s.accent];

    this.spawnAcc += (L.volume * 45 + L.bass * 30 + L.beat * 120) * i * dt * s.speed;
    while (this.spawnAcc >= 1 && this.particles.length < MAX_PARTICLES) {
      this.spawnAcc -= 1;
      this.particles.push({
        x: Math.random() * w,
        y: h + 10 * scale,
        vx: (Math.random() - 0.5) * 40 * scale,
        vy: -(60 + Math.random() * 140) * scale * (0.6 + L.mid),
        age: 0,
        life: 2 + Math.random() * 2.5,
        size: (2 + Math.random() * 4) * scale * (0.7 + L.treble),
        color: Math.floor(Math.random() * 3),
      });
    }
    if (this.spawnAcc >= 1) this.spawnAcc = 0;

    ctx.globalCompositeOperation = 'lighter';
    this.particles = this.particles.filter((p) => {
      const d = dt * s.speed;
      p.age += d;
      if (p.age >= p.life) return false;
      p.x += (p.vx + Math.sin(p.age * 2 + p.y * 0.01) * 20 * scale) * d;
      p.y += p.vy * d;
      if (p.y < -20 * scale) return false;
      const a = Math.min(1, i * (1 - p.age / p.life) * 0.9);
      ctx.fillStyle = hexToRgba(colors[p.color], a * 0.25);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (2 + 3 * g), 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = hexToRgba(colors[p.color], a);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, TWO_PI);
      ctx.fill();
      return true;
    });
  }

  private concert(ctx: CanvasRenderingContext2D, w: number, h: number, scale: number, s: AmbientSettings, frame: LevelFrame | null, dt: number) {
    // Hits come from the unsmoothed signal, so the lights land on the beat.
    const raw = clamp01((frame?.beat ?? 0) * s.sensitivity);
    this.wait -= dt;
    this.flash *= Math.exp(-dt * 8);
    this.fire *= Math.exp(-dt * 6);
    const onset = raw > 0.25 && raw - this.prevRaw > 0.12 && this.wait <= 0;
    if (onset) this.wait = 0.18;
    if (this.clock.tick(dt, onset, s.beatOffset / 1000)) {
      const power = Math.max(raw, 0.8);
      this.hits += 1;
      this.flash = power;
      // After 4 or 8 beats, jump to a different effect picked at random.
      if (--this.left <= 0) {
        this.scene = (this.scene + 1 + Math.floor(Math.random() * 3)) % 4;
        this.left = Math.random() < 0.5 ? 4 : 8;
      }
      this.seed = Math.random() * 100;
      // Four random top lights swing to a new position on every beat.
      this.heads.forEach((head) => (head.moved = false));
      [...this.heads].sort(() => Math.random() - 0.5).slice(0, 4).forEach((head) => {
        head.moved = true;
        head.target = Math.PI / 2 + (Math.random() - 0.5) * 2;
      });
      // Fire on every beat in the fire scene, and now and then in the others.
      if (this.scene === 0 || Math.random() < 0.15) this.fire = power;
    }
    const scene = this.scene;
    this.prevRaw = raw;

    const i = s.intensity / 100;
    const color = [FIRE[1], s.primary, s.secondary, s.accent][scene];
    ctx.globalCompositeOperation = 'lighter';

    // Coloured smoke rising from the stage.
    const wash = ctx.createLinearGradient(0, h, 0, 0);
    wash.addColorStop(0, hexToRgba(color, i * (0.1 + 0.4 * this.flash)));
    wash.addColorStop(1, hexToRgba(color, i * 0.12 * this.flash));
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, w, h);

    if (scene === 3) {
      // Wide white beams fanning out from two points.
      for (let n = 0; n < 10; n++) {
        const x = w * (n < 5 ? 0.3 : 0.7);
        const angle = -Math.PI / 2 + ((n % 5) - 2) * (0.22 + 0.1 * Math.floor(this.seed % 3));
        const reach = Math.hypot(w, h);
        const grad = ctx.createLinearGradient(x, h, x + Math.cos(angle) * reach, h + Math.sin(angle) * reach);
        grad.addColorStop(0, hexToRgba('#ffffff', i * (0.2 + 0.7 * this.flash)));
        grad.addColorStop(1, hexToRgba('#ffffff', 0));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(x, h);
        ctx.lineTo(x + Math.cos(angle - 0.035) * reach, h + Math.sin(angle - 0.035) * reach);
        ctx.lineTo(x + Math.cos(angle + 0.035) * reach, h + Math.sin(angle + 0.035) * reach);
        ctx.closePath();
        ctx.fill();
      }
    } else if (scene > 0) {
      // Thin lasers that jump to a new position on every hit.
      for (let n = 0; n < 8; n++) {
        const x = w * (0.06 + n * 0.126);
        const lean = Math.sin(this.seed + (n % 4) * 1.7) * 0.8 * (n < 4 ? 1 : -1);
        const x2 = x + Math.tan(lean + Math.sin(this.time * 0.5 + n) * 0.05) * h;
        for (const [width, alpha] of [[9, 0.14], [1.6, 0.9]]) {
          ctx.strokeStyle = hexToRgba(n % 3 ? color : '#ffffff', i * alpha * (0.45 + 0.55 * this.flash));
          ctx.lineWidth = width * scale;
          ctx.beginPath();
          ctx.moveTo(x, h);
          ctx.lineTo(x2, 0);
          ctx.stroke();
        }
      }
    }

    // Eight single sharp beams hanging from the top.
    const length = Math.hypot(w, h);
    this.heads.forEach((head, n) => {
      // Quick swing that settles well before the next beat.
      head.angle += (head.target - head.angle) * (1 - Math.exp(-dt * 12));
      const x = w * (0.07 + n * 0.123);
      const dx = Math.cos(head.angle);
      const dy = Math.sin(head.angle);
      const alpha = i * (head.moved ? 0.4 + 0.6 * this.flash : 0.35);
      const beam = head.moved ? '#ffffff' : n % 2 ? s.primary : s.secondary;
      for (const [spread, strength] of [[0.022, 0.4], [0.005, 1]]) {
        const grad = ctx.createLinearGradient(x, 0, x + dx * length, dy * length);
        grad.addColorStop(0, hexToRgba(beam, alpha * strength));
        grad.addColorStop(1, hexToRgba(beam, 0));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + Math.cos(head.angle - spread) * length, Math.sin(head.angle - spread) * length);
        ctx.lineTo(x + Math.cos(head.angle + spread) * length, Math.sin(head.angle + spread) * length);
        ctx.closePath();
        ctx.fill();
      }
    });

    // Straight fire jets: all up on the hit, then dropping fast.
    if (this.fire < 0.08) return;
    for (let n = 0; n < 8; n++) {
      // Outside the fire scene only every other jet fires, on a random side.
      if (scene !== 0 && n % 2 !== Math.floor(this.seed) % 2) continue;
      const x = w * (0.1 + n * 0.114);
      const height = h * 0.6 * this.fire * (0.9 + 0.1 * Math.sin(this.time * 23 + n * 4.1));
      for (const [width, k, c] of [[0.02, 1, FIRE[0]], [0.012, 0.9, FIRE[1]], [0.005, 0.75, FIRE[2]]] as const) {
        const half = w * width * 0.5;
        ctx.fillStyle = hexToRgba(c, i * 0.85);
        ctx.beginPath();
        ctx.moveTo(x - half, h);
        ctx.quadraticCurveTo(x - half * 1.8, h - height * k * 0.8, x, h - height * k);
        ctx.quadraticCurveTo(x + half * 1.8, h - height * k * 0.8, x + half, h);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  private screen(ctx: CanvasRenderingContext2D, w: number, h: number, s: AmbientSettings, L: Levels) {
    const i = s.intensity / 100;
    const cap = 0.45;
    const wash = ctx.createLinearGradient(0, 0, w, h);
    wash.addColorStop(0, hexToRgba(s.primary, Math.min(cap, i * (0.04 + 0.3 * L.bass))));
    wash.addColorStop(0.5, hexToRgba(s.accent, Math.min(cap, i * (0.03 + 0.25 * L.mid))));
    wash.addColorStop(1, hexToRgba(s.secondary, Math.min(cap, i * (0.04 + 0.3 * L.treble))));
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, w, h);

    const r = Math.hypot(w, h) / 2;
    const glow = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, r);
    glow.addColorStop(0, hexToRgba(s.accent, Math.min(cap, i * (0.2 * L.volume + 0.3 * L.beat))));
    glow.addColorStop(1, hexToRgba(s.accent, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
  }
}
