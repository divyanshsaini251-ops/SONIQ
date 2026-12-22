import { describe, expect, it } from 'vitest';
import { matchKey, SHORTCUTS, shortcutLabel } from '../src/services/system/shortcuts';
import {
  capFps, DEFAULT_SYSTEM_PREFS, GAMING_FPS, GAMING_RENDER_SCALE, sanitizeSystemPrefs, withGamingLimits,
} from '../src/services/system/systemPrefs';
import { DEFAULT_AMBIENT_PREFS } from '../src/services/visualizer/ambientPrefs';

const DEFAULT_AMBIENT_SETTINGS = DEFAULT_AMBIENT_PREFS.settings;

const key = (code: string, mods: Partial<Record<'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey', boolean>> = {}) => ({
  ctrlKey: true, altKey: true, shiftKey: false, metaKey: false, code, ...mods,
});

describe('keyboard shortcuts', () => {
  it('have unique accelerators', () => {
    expect(new Set(SHORTCUTS.map((s) => s.accelerator)).size).toBe(SHORTCUTS.length);
  });

  it('match Ctrl+Alt combinations only', () => {
    expect(matchKey(key('Space'))).toBe('playPause');
    expect(matchKey(key('KeyG'))).toBe('gaming');
    expect(matchKey(key('Space', { altKey: false }))).toBeNull();
    expect(matchKey(key('Space', { shiftKey: true }))).toBeNull();
    expect(matchKey(key('KeyQ'))).toBeNull();
  });

  it('skip desktop-only shortcuts in the browser', () => {
    // Tests run outside Tauri, i.e. as the web build.
    expect(matchKey(key('KeyL'))).toBeNull();
  });

  it('format labels for people', () => {
    expect(shortcutLabel('Control+Alt+ArrowRight')).toBe('Ctrl + Alt + →');
  });
});

describe('Gaming Mode', () => {
  it('caps frame rate and resolution only when on', () => {
    const s = { ...DEFAULT_AMBIENT_SETTINGS, fps: 60, renderScale: 1 };
    expect(withGamingLimits(s, false)).toBe(s);
    const g = withGamingLimits(s, true);
    expect(g.fps).toBe(GAMING_FPS);
    expect(g.renderScale).toBe(GAMING_RENDER_SCALE);
    expect(withGamingLimits({ ...s, fps: 20 }, true).fps).toBe(20);
    expect(capFps(120, true)).toBe(GAMING_FPS);
    expect(capFps(120, false)).toBe(120);
  });

  it('validates saved system settings', () => {
    expect(sanitizeSystemPrefs(null)).toEqual(DEFAULT_SYSTEM_PREFS);
    expect(sanitizeSystemPrefs({ gamingMode: true, shortcuts: 'yes' })).toEqual({ ...DEFAULT_SYSTEM_PREFS, gamingMode: true });
  });
});
