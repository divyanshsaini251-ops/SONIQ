import { describe, expect, it } from 'vitest';
import { AUDIO_PREFS_KEY, loadAudioPrefs, sanitizeAudioPrefs, saveAudioPrefs } from '../src/services/audio/audioPrefs';
import { barRects } from '../src/services/visualizer/renderers';
import { MemoryStore } from '../src/utils/storage';

describe('audio preferences', () => {
  it('round-trips through storage', () => {
    const mem = new MemoryStore();
    saveAudioPrefs({ deviceName: 'Speakers', sensitivity: 2, smoothing: 0.3, fps: 30, mode: 'circular' }, mem);
    expect(loadAudioPrefs(mem)).toEqual({ deviceName: 'Speakers', sensitivity: 2, smoothing: 0.3, fps: 30, mode: 'circular' });
  });
  it('clamps bad values and falls back on corrupt JSON', () => {
    const p = sanitizeAudioPrefs({ sensitivity: 999, smoothing: -4, fps: 1, mode: 'nope', deviceName: 5 });
    expect(p.sensitivity).toBe(4);
    expect(p.smoothing).toBe(0);
    expect(p.fps).toBe(15);
    expect(p.mode).toBe('bars');
    expect(p.deviceName).toBeNull();
    const mem = new MemoryStore();
    mem.setItem(AUDIO_PREFS_KEY, '{oops');
    expect(loadAudioPrefs(mem).mode).toBe('bars');
  });
});

describe('barRects', () => {
  it('lays bars out left to right from the bottom edge', () => {
    const r = barRects([0, 0.5, 1], 300, 100);
    expect(r).toHaveLength(3);
    expect(r[0].x).toBeLessThan(r[1].x);
    expect(r[2].h).toBeGreaterThan(r[1].h);
    expect(r[1].y + r[1].h).toBeCloseTo(100);
    expect(r[0].h).toBeGreaterThanOrEqual(2);
  });
  it('handles empty and invalid sizes', () => {
    expect(barRects([], 100, 100)).toEqual([]);
    expect(barRects([1], 0, 100)).toEqual([]);
    expect(barRects([5], 100, 100)[0].h).toBeLessThanOrEqual(100);
  });
});
