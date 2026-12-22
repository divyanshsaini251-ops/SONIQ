import { describe, expect, it } from 'vitest';
import { createSettingsStore, sanitizeSettings, SETTINGS_KEY } from '../src/stores/settings';
import { MemoryStore } from '../src/utils/storage';
import { cacheKey, fetchLyrics, pickBest } from '../src/services/lyrics/lrclib';

describe('settings persistence', () => {
  it('persists and reloads lyric settings and themes', () => {
    const mem = new MemoryStore();
    const a = createSettingsStore(mem);
    a.updateLyrics({ style: 'fade', fontSize: 64 });
    a.saveCurrentAsTheme('Mine');
    const b = createSettingsStore(mem);
    expect(b.get().lyrics.style).toBe('fade');
    expect(b.get().lyrics.fontSize).toBe(64);
    expect(b.get().customThemes[0].name).toBe('Mine');
  });

  it('clamps and rejects invalid persisted values', () => {
    const s = sanitizeSettings({ lyrics: { fontSize: 9999, activeColor: 'red', style: 'nope', offsetMs: -99999 } });
    expect(s.lyrics.fontSize).toBe(120);
    expect(s.lyrics.activeColor).toMatch(/^#/);
    expect(s.lyrics.style).toBe('karaoke');
    expect(s.lyrics.offsetMs).toBe(-5000);
  });

  it('keeps the newer lyric styles', () => {
    for (const style of ['stack3d', 'bounce', 'aurora'] as const) {
      expect(sanitizeSettings({ lyrics: { style } }).lyrics.style).toBe(style);
    }
  });

  it('survives corrupted JSON and resets to defaults', () => {
    const mem = new MemoryStore();
    mem.setItem(SETTINGS_KEY, '{not json');
    const s = createSettingsStore(mem);
    expect(s.get().lyrics.style).toBe('karaoke');
    s.updateLyrics({ fontSize: 80 });
    s.reset();
    expect(s.get().lyrics.fontSize).toBe(40);
  });

  it('applies preset themes', () => {
    const s = createSettingsStore(new MemoryStore());
    s.applyTheme('cyber-cyan');
    expect(s.get().lyrics.activeColor).toBe('#4ff3ff');
  });
});

describe('LRCLIB client', () => {
  const ok = (body: unknown) => async () => ({ ok: true, status: 200, json: async () => body });

  it('fetches, parses and caches synced lyrics', async () => {
    const mem = new MemoryStore();
    const q = { title: 'Song', artist: 'Artist', duration: 120 };
    const res = await fetchLyrics(q, mem, ok({ syncedLyrics: '[00:01.00]hi there' }));
    expect(res.source).toBe('lrclib');
    expect(res.lyrics?.synced).toBe(true);
    expect(mem.getItem(cacheKey(q))).not.toBeNull();

    const failing = async () => { throw new Error('offline'); };
    const again = await fetchLyrics(q, mem, failing);
    expect(again.source).toBe('cache');
  });

  it('falls back to search on 404 and prefers synced, closest duration', async () => {
    const calls: string[] = [];
    const fetcher = async (url: string) => {
      calls.push(url);
      return url.includes('/get?')
        ? { ok: false, status: 404, json: async () => ({}) }
        : { ok: true, status: 200, json: async () => [
            { plainLyrics: 'x', duration: 100 },
            { syncedLyrics: '[00:01.00]a', duration: 300 },
            { syncedLyrics: '[00:01.00]b', duration: 121 },
          ] };
    };
    const res = await fetchLyrics({ title: 'T', artist: 'A', duration: 120 }, new MemoryStore(), fetcher);
    expect(calls).toHaveLength(2);
    expect(res.lyrics?.lines[0].text).toBe('b');
  });

  it('returns none when nothing is found and throws on server errors', async () => {
    const notFound = async (url: string) =>
      url.includes('/get?') ? { ok: false, status: 404, json: async () => ({}) } : { ok: true, status: 200, json: async () => [] };
    expect((await fetchLyrics({ title: 'x', artist: 'y' }, new MemoryStore(), notFound)).source).toBe('none');
    const boom = async () => ({ ok: false, status: 500, json: async () => ({}) });
    await expect(fetchLyrics({ title: 'x', artist: 'y' }, new MemoryStore(), boom)).rejects.toThrow(/500/);
  });

  it('pickBest handles empty input', () => {
    expect(pickBest([])).toBeNull();
  });
});
