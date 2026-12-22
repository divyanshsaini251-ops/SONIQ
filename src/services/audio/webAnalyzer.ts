/**
 * Browser port of src-tauri/src/audio/analyzer.rs and fft.rs, so the web app
 * produces the same AudioFrame numbers as the desktop app. Pure computation:
 * no Web Audio access, so it is unit-tested.
 */
import type { AudioConfig, AudioFrame } from '../../types/audio';

export const FFT_SIZE = 2048;
export const BAR_COUNT = 64;
export const WAVE_POINTS = 128;

const MIN_FREQ = 30;
const MAX_FREQ = 16_000;
/** Levels span from -70 dB (0.0) to 0 dB (1.0). */
const DB_RANGE = 70;
/** Music has less energy at high frequencies; this tilt keeps treble visible. */
const TILT_DB_PER_OCTAVE = 3;
const TILT_START_HZ = 200;

export const DEFAULT_AUDIO_CONFIG: AudioConfig = { sensitivity: 1, smoothing: 0.6, fps: 60 };

/** Clamps every value into a safe range and replaces NaN with defaults. */
export function sanitizeAudioConfig(c: AudioConfig): AudioConfig {
  const d = DEFAULT_AUDIO_CONFIG;
  const fix = (v: number, lo: number, hi: number, fallback: number) =>
    Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;
  return {
    sensitivity: fix(c.sensitivity, 0.1, 4, d.sensitivity),
    smoothing: fix(c.smoothing, 0, 0.95, d.smoothing),
    fps: Math.round(fix(c.fps, 15, 120, d.fps)),
  };
}

export function isSilent(f: AudioFrame): boolean {
  return f.volume < 0.002 && f.bars.every((b) => b < 0.002);
}

/** Small radix-2 FFT, in place. `n` must be a power of two. */
export class Fft {
  private readonly cos: Float32Array;
  private readonly sin: Float32Array;
  private readonly rev: Uint32Array;

  constructor(readonly n: number) {
    if (n < 2 || (n & (n - 1)) !== 0) throw new Error('FFT size must be a power of two');
    const bits = Math.log2(n);
    this.rev = new Uint32Array(n);
    for (let i = 0; i < n; i++) {
      let r = 0;
      for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
      this.rev[i] = r;
    }
    this.cos = new Float32Array(n / 2);
    this.sin = new Float32Array(n / 2);
    for (let k = 0; k < n / 2; k++) {
      this.cos[k] = Math.cos((2 * Math.PI * k) / n);
      this.sin[k] = -Math.sin((2 * Math.PI * k) / n);
    }
  }

  forward(re: Float32Array, im: Float32Array): void {
    const n = this.n;
    for (let i = 0; i < n; i++) {
      const j = this.rev[i];
      if (j > i) {
        [re[i], re[j]] = [re[j], re[i]];
        [im[i], im[j]] = [im[j], im[i]];
      }
    }
    for (let size = 2; size <= n; size <<= 1) {
      const half = size / 2;
      const step = n / size;
      for (let start = 0; start < n; start += size) {
        for (let k = 0; k < half; k++) {
          const wr = this.cos[k * step];
          const wi = this.sin[k * step];
          const a = start + k;
          const b = a + half;
          const tr = re[b] * wr - im[b] * wi;
          const ti = re[b] * wi + im[b] * wr;
          re[b] = re[a] - tr;
          im[b] = im[a] - ti;
          re[a] += tr;
          im[a] += ti;
        }
      }
    }
  }
}

export class Analyzer {
  readonly centers: number[] = [];
  readonly edges: [number, number][] = [];
  private readonly fft = new Fft(FFT_SIZE);
  private readonly window = new Float32Array(FFT_SIZE);
  private readonly windowSum: number;
  private readonly buf = new Float32Array(FFT_SIZE);
  private readonly re = new Float32Array(FFT_SIZE);
  private readonly im = new Float32Array(FFT_SIZE);
  private readonly bars = new Array<number>(BAR_COUNT).fill(0);
  private volume = 0;
  private bassAvg = 0;
  private beat = 0;

  constructor(readonly sampleRate: number) {
    const n = FFT_SIZE;
    let sum = 0;
    for (let i = 0; i < n; i++) {
      this.window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
      sum += this.window[i];
    }
    this.windowSum = sum;

    const maxFreq = Math.min(MAX_FREQ, (sampleRate / 2) * 0.98);
    const ratio = maxFreq / MIN_FREQ;
    const toBin = (f: number) => (f * n) / sampleRate;
    const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
    for (let b = 0; b < BAR_COUNT; b++) {
      const f0 = MIN_FREQ * ratio ** (b / BAR_COUNT);
      const f1 = MIN_FREQ * ratio ** ((b + 1) / BAR_COUNT);
      const lo = clamp(Math.floor(toBin(f0)), 1, n / 2 - 1);
      const hi = clamp(Math.ceil(toBin(f1)), lo, n / 2 - 1);
      this.edges.push([lo, hi]);
      this.centers.push(Math.sqrt(f0 * f1));
    }
  }

  private band(values: number[], loHz: number, hiHz: number): number {
    let sum = 0;
    let count = 0;
    values.forEach((v, i) => {
      const f = this.centers[i];
      if (f >= loHz && f < hiHz) {
        sum += v;
        count++;
      }
    });
    return count === 0 ? 0 : sum / count;
  }

  /** Analyses the newest FFT_SIZE samples (zero-padded if fewer). */
  analyze(samples: ArrayLike<number>, config: AudioConfig): AudioFrame {
    const cfg = sanitizeAudioConfig(config);
    const n = FFT_SIZE;
    const start = Math.max(0, samples.length - n);
    const pad = n - (samples.length - start);
    for (let i = 0; i < n; i++) {
      const s = i < pad ? 0 : samples[start + i - pad];
      this.buf[i] = s;
      this.re[i] = s * this.window[i];
      this.im[i] = 0;
    }
    this.fft.forward(this.re, this.im);

    const raw = new Array<number>(BAR_COUNT).fill(0);
    this.edges.forEach(([lo, hi], b) => {
      let sum = 0;
      for (let k = lo; k <= hi; k++) {
        sum += (2 * Math.hypot(this.re[k], this.im[k])) / this.windowSum;
      }
      const amp = (sum / (hi - lo + 1)) * cfg.sensitivity;
      const c = this.centers[b];
      const tilt = c > TILT_START_HZ ? TILT_DB_PER_OCTAVE * Math.log2(c / TILT_START_HZ) : 0;
      const db = 20 * Math.log10(amp + 1e-9) + tilt;
      raw[b] = Math.min(1, Math.max(0, (db + DB_RANGE) / DB_RANGE));
    });

    // Fast attack, slower release.
    const rise = cfg.smoothing * 0.4;
    const fall = cfg.smoothing;
    for (let b = 0; b < BAR_COUNT; b++) {
      const k = raw[b] > this.bars[b] ? rise : fall;
      this.bars[b] = this.bars[b] * k + raw[b] * (1 - k);
    }

    let sq = 0;
    for (let i = 0; i < n; i++) sq += this.buf[i] * this.buf[i];
    const rms = Math.sqrt(sq / n);
    const volDb = 20 * Math.log10(rms * cfg.sensitivity + 1e-9);
    const volRaw = Math.min(1, Math.max(0, (volDb + 60) / 60));
    const vk = volRaw > this.volume ? rise : fall;
    this.volume = this.volume * vk + volRaw * (1 - vk);

    // Beat: bass jumping above its own recent average.
    const bassRaw = this.band(raw, 0, 250);
    this.bassAvg = this.bassAvg * 0.94 + bassRaw * 0.06;
    const onset = Math.max(0, bassRaw - this.bassAvg * 1.15 - 0.03);
    this.beat = Math.max(this.beat * 0.88, Math.min(1, onset * 5));

    const chunk = n / WAVE_POINTS;
    const waveform: number[] = [];
    for (let i = 0; i < WAVE_POINTS; i++) {
      let peak = 0;
      for (let j = i * chunk; j < (i + 1) * chunk; j++) {
        if (Math.abs(this.buf[j]) > Math.abs(peak)) peak = this.buf[j];
      }
      waveform.push(Math.min(1, Math.max(-1, peak * cfg.sensitivity)));
    }

    return {
      bass: this.band(this.bars, 0, 250),
      mid: this.band(this.bars, 250, 4000),
      treble: this.band(this.bars, 4000, Infinity),
      bars: [...this.bars],
      waveform,
      volume: this.volume,
      beat: this.beat,
      sampleRate: Math.round(this.sampleRate),
    };
  }
}
