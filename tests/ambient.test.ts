import { afterEach, describe, expect, it, vi } from 'vitest';
import { AmbientRenderer, demoLevels, hexToRgba, shapeLevels, ZERO_LEVELS } from '../src/services/visualizer/ambientEngine';
import {
  AMBIENT_PREFS_KEY, allPresets, applyPreset, deleteCustomPreset, loadAmbientPrefs, matchingPresetId,
  sanitizeAmbientPrefs, sanitizeAmbientSettings, saveAmbientPrefs, saveCustomPreset, updateSettings, DEFAULT_AMBIENT_PREFS,
} from '../src/services/visualizer/ambientPrefs';
import { BASE_SETTINGS, BUILTIN_PRESETS } from '../src/services/visualizer/ambientPresets';
import { BeatClock } from '../src/services/visualizer/beatClock';
import { pickColors } from '../src/hooks/useAlbumColors';
import { MemoryStore } from '../src/utils/storage';
import type { AmbientMode } from '../src/types/ambient';

const loud = { bass: 0.9, mid: 0.7, treble: 0.5, volume: 0.8, beat: 0.9 };

function fakeCtx() {
  const calls: string[] = [];
  const gradient = { addColorStop: () => undefined };
  const ctx = new Proxy({}, {
    get: (_t, key: string) => (key === 'createRadialGradient' || key === 'createLinearGradient' ? () => gradient : () => { calls.push(key); }),
    set: () => true,
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

describe('level shaping', () => {
  it('applies sensitivity and band response, clamped to 0..1', () => {
    const s = { ...BASE_SETTINGS, smoothing: 0, sensitivity: 2, bassResponse: 2, midResponse: 0 };
    const out = shapeLevels(loud, s, ZERO_LEVELS, 1 / 30);
    expect(out.bass).toBe(1);
    expect(out.mid).toBe(0);
    expect(out.volume).toBeCloseTo(1);
  });
  it('smooths: rises gradually and falls back to zero with no audio', () => {
    const s = { ...BASE_SETTINGS, smoothing: 0.8, sensitivity: 1, bassResponse: 1 };
    let l = ZERO_LEVELS;
    l = shapeLevels(loud, s, l, 1 / 60);
    expect(l.bass).toBeGreaterThan(0);
    expect(l.bass).toBeLessThan(0.9);
    for (let i = 0; i < 400; i++) l = shapeLevels(null, s, l, 1 / 60);
    expect(l.bass).toBeLessThan(0.01);
  });
  it('does nothing when no time has passed', () => {
    const l = shapeLevels(loud, BASE_SETTINGS, { ...ZERO_LEVELS, bass: 0.3 }, 0);
    expect(l.bass).toBeCloseTo(0.3);
  });
});

describe('helpers', () => {
  it('converts hex to rgba and survives bad input', () => {
    expect(hexToRgba('#ff0080', 0.5)).toBe('rgba(255,0,128,0.500)');
    expect(hexToRgba('nope', 2)).toBe('rgba(255,255,255,1.000)');
  });
  it('demo signal stays within 0..1 and beats about twice a second', () => {
    for (let t = 0; t < 10; t += 0.07) {
      for (const v of Object.values(demoLevels(t))) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
    }
    expect(demoLevels(0).bass).toBeGreaterThan(demoLevels(0.45).bass);
  });
});

describe('renderer', () => {
  const modes: AmbientMode[] = ['aurora', 'edge', 'pulse', 'particles', 'screen', 'album', 'concert'];
  for (const mode of modes) {
    it(`${mode} draws for loud audio and idles on silence`, () => {
      const r = new AmbientRenderer();
      const { ctx } = fakeCtx();
      const s = { ...BASE_SETTINGS, mode, smoothing: 0 };
      let drew = false;
      for (let i = 0; i < 30; i++) drew = r.draw(ctx, 320, 180, 0.5, loud, s, 1 / 30) || drew;
      expect(drew).toBe(true);
      const silent = new AmbientRenderer();
      expect(silent.draw(ctx, 320, 180, 0.5, null, s, 1 / 30)).toBe(false);
    });
  }
  it('uses different drawing for different modes', () => {
    const run = (mode: AmbientMode) => {
      const { ctx, calls } = fakeCtx();
      const r = new AmbientRenderer();
      for (let i = 0; i < 10; i++) r.draw(ctx, 320, 180, 0.5, loud, { ...BASE_SETTINGS, mode, smoothing: 0 }, 1 / 30);
      return calls.join(',');
    };
    expect(run('particles')).toContain('arc');
    expect(run('edge')).not.toContain('arc');
    expect(run('aurora')).not.toBe(run('screen'));
  });
});

describe('concert lighting between songs', () => {
  afterEach(() => vi.restoreAllMocks());

  for (const pause of [0, 1, 2, 4, 10]) {
    it(`keeps to the beat of the next song after a ${pause} s pause`, () => {
      const tick = vi.spyOn(BeatClock.prototype, 'tick');
      const r = new AmbientRenderer();
      const { ctx } = fakeCtx();
      const s = { ...BASE_SETTINGS, mode: 'concert' as const, smoothing: 0, sensitivity: 1 };
      const start = 20 + pause;
      const errors: number[] = [];
      let idle = false;
      for (let t = 0; t < start + 20;) {
        // Like the overlay: 60 fps, or 5 fps while there is nothing to draw.
        const dt: number = idle ? 0.2 : 1 / 60;
        t += dt;
        const period = t < 20 ? 60 / 100 : 60 / 128;
        const since = (t < 20 ? t : t - start) % period;
        const kick = Math.exp(-since * 9);
        const frame = t >= 20 && t < start ? null : { bass: kick, mid: 0.3, treble: 0.3, volume: 0.4, beat: kick };
        idle = !r.draw(ctx, 320, 180, 0.5, frame, s, dt);
        if (t > start + 8 && tick.mock.results.at(-1)?.value) errors.push(Math.min(since, period - since));
      }
      expect(errors.length).toBeGreaterThanOrEqual(24);
      expect(Math.max(...errors)).toBeLessThan(0.05);
    });
  }
});

describe('ambient preferences and presets', () => {
  it('ships the nine named presets', () => {
    expect(BUILTIN_PRESETS.map((p) => p.name)).toEqual([
      'Violet Aurora', 'Midnight Pulse', 'Neon Cyber', 'Arctic Waves', 'Emerald Flow', 'Rose Glow', 'Solar Flare', 'Custom Spectrum', 'Live Concert',
    ]);
  });
  it('round-trips through storage', () => {
    const mem = new MemoryStore();
    const prefs = updateSettings({ ...DEFAULT_AMBIENT_PREFS, monitor: 1 }, { mode: 'pulse', intensity: 33 });
    saveAmbientPrefs(prefs, mem);
    const back = loadAmbientPrefs(mem);
    expect(back.settings.mode).toBe('pulse');
    expect(back.settings.intensity).toBe(33);
    expect(back.monitor).toBe(1);
  });
  it('clamps invalid values and survives corrupt JSON', () => {
    const s = sanitizeAmbientSettings({ intensity: 999, speed: 0, primary: 'red', mode: 'x', fps: 1000, renderScale: 0 });
    expect(s.intensity).toBe(100);
    expect(s.speed).toBe(0.2);
    expect(s.primary).toBe(BASE_SETTINGS.primary);
    expect(s.mode).toBe('aurora');
    expect(s.fps).toBe(60);
    expect(s.renderScale).toBe(0.3);
    const mem = new MemoryStore();
    mem.setItem(AMBIENT_PREFS_KEY, '{bad');
    expect(loadAmbientPrefs(mem).settings.mode).toBe('aurora');
    expect(sanitizeAmbientPrefs(null).customPresets).toEqual([]);
  });
  it('applies, saves and deletes presets', () => {
    let prefs = applyPreset(DEFAULT_AMBIENT_PREFS, 'solar-flare');
    expect(prefs.settings.mode).toBe('edge');
    expect(matchingPresetId(prefs)).toBe('solar-flare');
    prefs = updateSettings(prefs, { glow: 5 });
    expect(matchingPresetId(prefs)).toBeNull();
    prefs = saveCustomPreset(prefs, '  Mine  ');
    expect(prefs.customPresets[0].name).toBe('Mine');
    expect(matchingPresetId(prefs)).toBe(prefs.customPresets[0].id);
    prefs = saveCustomPreset(prefs, 'Second');
    expect(new Set(allPresets(prefs).map((p) => p.id)).size).toBe(allPresets(prefs).length);
    prefs = deleteCustomPreset(prefs, prefs.customPresets[0].id);
    expect(prefs.customPresets).toHaveLength(1);
  });
});

describe('album colours', () => {
  const pixels = (...groups: [number, number[]][]) => groups.flatMap(([n, rgb]) => Array.from({ length: n }, () => [...rgb, 255]).flat());
  it('prefers vivid colours over grey and brightens dark ones', () => {
    const c = pickColors(pixels([60, [30, 30, 30]], [20, [220, 0, 0]], [15, [0, 0, 110]]));
    expect(c?.primary).toBe('#dc0000');
    expect([c?.secondary, c?.accent]).toContain('#0000dc');
  });
  it('repeats a single colour and handles no pixels', () => {
    expect(pickColors(pixels([5, [0, 220, 0]]))).toEqual({ primary: '#00dc00', secondary: '#00dc00', accent: '#00dc00' });
    expect(pickColors([])).toBeNull();
  });
});

describe('black screen and beat timing', () => {
  it('default to off, survive saving and are clamped', () => {
    const old = sanitizeAmbientSettings({ mode: 'pulse' });
    expect(old.blackout).toBe(false);
    expect(old.beatOffset).toBe(0);
    const s = sanitizeAmbientSettings({ mode: 'concert', blackout: true, beatOffset: -999 });
    expect(s).toMatchObject({ mode: 'concert', blackout: true, beatOffset: -200 });
  });
});
