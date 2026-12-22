import { describe, expect, it } from 'vitest';
import {
  DEFAULT_OVERLAY_PREFS, loadOverlayPrefs, patchOverlayGeometry, saveOverlayPrefs, sanitizeOverlayPrefs, OVERLAY_PREFS_KEY,
} from '../src/services/overlay/overlayPrefs';
import { createSettingsStore } from '../src/stores/settings';
import { MemoryStore } from '../src/utils/storage';

describe('overlay preferences', () => {
  it('round-trips saved settings', () => {
    const mem = new MemoryStore();
    saveOverlayPrefs({ ...DEFAULT_OVERLAY_PREFS, x: 120, y: 80, width: 900, opacity: 70, locked: true }, mem);
    const p = loadOverlayPrefs(mem);
    expect(p).toMatchObject({ x: 120, y: 80, width: 900, opacity: 70, locked: true });
  });
  it('never restores click-through on a new launch', () => {
    const mem = new MemoryStore();
    saveOverlayPrefs({ ...DEFAULT_OVERLAY_PREFS, clickThrough: true }, mem);
    expect(loadOverlayPrefs(mem).clickThrough).toBe(false);
  });
  it('clamps invalid values and survives corrupt JSON', () => {
    const p = sanitizeOverlayPrefs({ width: 1, height: 99999, opacity: 0, x: 'a', y: 1e9, alwaysOnTop: 'yes' });
    expect(p.width).toBe(300);
    expect(p.height).toBe(1500);
    expect(p.opacity).toBe(20);
    expect(p.x).toBeNull();
    expect(p.y).toBeNull();
    expect(p.alwaysOnTop).toBe(true);
    const mem = new MemoryStore();
    mem.setItem(OVERLAY_PREFS_KEY, '{nope');
    expect(loadOverlayPrefs(mem).width).toBe(DEFAULT_OVERLAY_PREFS.width);
  });
  it('geometry patches keep the other settings', () => {
    const mem = new MemoryStore();
    saveOverlayPrefs({ ...DEFAULT_OVERLAY_PREFS, opacity: 60, locked: true }, mem);
    patchOverlayGeometry({ x: 10, y: 20, width: 800, height: 200 }, mem);
    expect(loadOverlayPrefs(mem)).toMatchObject({ x: 10, y: 20, width: 800, height: 200, opacity: 60, locked: true });
  });
});

describe('settings sharing between windows', () => {
  it('reload picks up changes written by another window', () => {
    const mem = new MemoryStore();
    const dashboard = createSettingsStore(mem);
    const overlay = createSettingsStore(mem);
    dashboard.updateLyrics({ style: 'fade', fontSize: 72 });
    expect(overlay.get().lyrics.style).toBe('karaoke');
    let notified = 0;
    overlay.subscribe(() => notified++);
    overlay.reload();
    expect(overlay.get().lyrics.style).toBe('fade');
    expect(overlay.get().lyrics.fontSize).toBe(72);
    expect(notified).toBe(1);
  });
});
