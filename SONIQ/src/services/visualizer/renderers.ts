import type { AudioFrame } from '../../types/audio';

export type VisualizerMode = 'bars' | 'circular' | 'waveform';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Bar rectangles growing up from the bottom edge. */
export function barRects(values: readonly number[], width: number, height: number, gapRatio = 0.3): Rect[] {
  const n = values.length;
  if (n === 0 || width <= 0 || height <= 0) return [];
  const slot = width / n;
  const w = Math.max(1, slot * (1 - gapRatio));
  return values.map((v, i) => {
    const clamped = Math.min(1, Math.max(0, v));
    const h = Math.max(2, clamped * height * 0.95);
    return { x: i * slot + (slot - w) / 2, y: height - h, w, h };
  });
}

const VIOLET = '#8b5cf6';
const CYAN = '#22d3ee';

function horizontalGradient(ctx: CanvasRenderingContext2D, w: number): CanvasGradient {
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, VIOLET);
  g.addColorStop(1, CYAN);
  return g;
}

function drawBars(ctx: CanvasRenderingContext2D, w: number, h: number, f: AudioFrame | null) {
  ctx.fillStyle = horizontalGradient(ctx, w);
  for (const r of barRects(f ? f.bars : new Array<number>(64).fill(0), w, h)) {
    ctx.globalAlpha = f ? 0.55 + 0.45 * (r.h / h) : 0.25;
    ctx.fillRect(r.x, r.y, r.w, r.h);
  }
  ctx.globalAlpha = 1;
}

function drawCircular(ctx: CanvasRenderingContext2D, w: number, h: number, f: AudioFrame | null) {
  const cx = w / 2;
  const cy = h / 2;
  const unit = Math.min(w, h);
  const base = unit * 0.2 * (1 + (f ? f.beat * 0.1 : 0));
  const bars = f ? f.bars : new Array<number>(64).fill(0);
  const n = bars.length;
  const total = n * 2; // mirrored left/right so the ring is symmetric
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(2, (2 * Math.PI * base) / total - 2);
  ctx.strokeStyle = horizontalGradient(ctx, w);
  for (let i = 0; i < total; i++) {
    const v = bars[i < n ? i : total - 1 - i];
    const angle = (i / total) * Math.PI * 2 - Math.PI / 2;
    const len = 3 + v * unit * 0.22;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * base, cy + Math.sin(angle) * base);
    ctx.lineTo(cx + Math.cos(angle) * (base + len), cy + Math.sin(angle) * (base + len));
    ctx.stroke();
  }
}

function drawWaveform(ctx: CanvasRenderingContext2D, w: number, h: number, f: AudioFrame | null) {
  const pts = f ? f.waveform : new Array<number>(128).fill(0);
  const mid = h / 2;
  const amp = h * 0.42;
  ctx.beginPath();
  pts.forEach((v, i) => {
    const x = (i / (pts.length - 1)) * w;
    const y = mid - v * amp;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.lineWidth = 2.5;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = horizontalGradient(ctx, w);
  ctx.stroke();
}

/** Clears and draws one frame. `frame` null draws a quiet idle state. */
export function drawVisualizer(ctx: CanvasRenderingContext2D, mode: VisualizerMode, frame: AudioFrame | null, w: number, h: number) {
  ctx.clearRect(0, 0, w, h);
  if (mode === 'bars') drawBars(ctx, w, h, frame);
  else if (mode === 'circular') drawCircular(ctx, w, h, frame);
  else drawWaveform(ctx, w, h, frame);
}
