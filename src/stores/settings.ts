import { useSyncExternalStore } from 'react';
import type { ColorTheme, LyricsSettings, Settings } from '../types/settings';
import { DEFAULT_SETTINGS, FONT_FAMILIES, LYRIC_STYLES, PRESET_THEMES } from './defaults';
import { LocalStorageStore, type KeyValueStore } from '../utils/storage';

export const SETTINGS_KEY = 'soniq.settings.v1';
const HEX = /^#[0-9a-fA-F]{6}$/;
const STYLES: string[] = LYRIC_STYLES.map((s) => s.value);

const clamp = (n: unknown, min: number, max: number, fallback: number) =>
  typeof n === 'number' && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
const hex = (v: unknown, fallback: string) => (typeof v === 'string' && HEX.test(v) ? v : fallback);

/** Validates untrusted persisted data and fills gaps from defaults. */
export function sanitizeSettings(input: unknown): Settings {
  const d = DEFAULT_SETTINGS;
  if (!input || typeof input !== 'object') return structuredClone(d);
  const raw = input as Partial<Settings>;
  const l = (raw.lyrics ?? {}) as Partial<LyricsSettings>;

  const lyrics: LyricsSettings = {
    style: STYLES.includes(l.style as string) ? (l.style as LyricsSettings['style']) : d.lyrics.style,
    fontFamily: typeof l.fontFamily === 'string' && (FONT_FAMILIES as readonly string[]).includes(l.fontFamily)
      ? l.fontFamily : d.lyrics.fontFamily,
    fontSize: clamp(l.fontSize, 14, 120, d.lyrics.fontSize),
    fontWeight: clamp(l.fontWeight, 300, 900, d.lyrics.fontWeight),
    activeColor: hex(l.activeColor, d.lyrics.activeColor),
    inactiveColor: hex(l.inactiveColor, d.lyrics.inactiveColor),
    upcomingColor: hex(l.upcomingColor, d.lyrics.upcomingColor),
    glow: clamp(l.glow, 0, 100, d.lyrics.glow),
    letterSpacing: clamp(l.letterSpacing, -2, 12, d.lyrics.letterSpacing),
    lineHeight: clamp(l.lineHeight, 1, 2.2, d.lyrics.lineHeight),
    align: ['left', 'center', 'right'].includes(l.align as string) ? (l.align as LyricsSettings['align']) : d.lyrics.align,
    opacity: clamp(l.opacity, 20, 100, d.lyrics.opacity),
    offsetMs: clamp(l.offsetMs, -5000, 5000, d.lyrics.offsetMs),
  };

  const customThemes: ColorTheme[] = Array.isArray(raw.customThemes)
    ? raw.customThemes
        .filter((t): t is ColorTheme => !!t && typeof t.id === 'string' && typeof t.name === 'string')
        .slice(0, 50)
        .map((t) => ({
          id: t.id,
          name: t.name.slice(0, 40),
          activeColor: hex(t.activeColor, '#ffffff'),
          inactiveColor: hex(t.inactiveColor, '#888888'),
          upcomingColor: hex(t.upcomingColor, '#444444'),
        }))
    : [];

  return { version: 1, lyrics, themeId: typeof raw.themeId === 'string' ? raw.themeId : d.themeId, customThemes };
}

type Listener = () => void;

export function createSettingsStore(storage: KeyValueStore) {
  const load = (): Settings => {
    const saved = storage.getItem(SETTINGS_KEY);
    if (!saved) return structuredClone(DEFAULT_SETTINGS);
    try {
      return sanitizeSettings(JSON.parse(saved));
    } catch {
      return structuredClone(DEFAULT_SETTINGS);
    }
  };

  let state = load();
  const listeners = new Set<Listener>();
  const commit = (next: Settings) => {
    state = next;
    storage.setItem(SETTINGS_KEY, JSON.stringify(state));
    listeners.forEach((fn) => fn());
  };

  return {
    get: () => state,
    subscribe(fn: Listener) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    updateLyrics(patch: Partial<LyricsSettings>) {
      commit(sanitizeSettings({ ...state, lyrics: { ...state.lyrics, ...patch } }));
    },
    applyTheme(id: string) {
      const theme = [...PRESET_THEMES, ...state.customThemes].find((t) => t.id === id);
      if (!theme) return;
      commit(sanitizeSettings({
        ...state,
        themeId: id,
        lyrics: { ...state.lyrics, activeColor: theme.activeColor, inactiveColor: theme.inactiveColor, upcomingColor: theme.upcomingColor },
      }));
    },
    saveCurrentAsTheme(name: string) {
      const l = state.lyrics;
      const theme: ColorTheme = {
        id: `custom-${Date.now().toString(36)}`,
        name: name.trim() || 'My theme',
        activeColor: l.activeColor, inactiveColor: l.inactiveColor, upcomingColor: l.upcomingColor,
      };
      commit(sanitizeSettings({ ...state, themeId: theme.id, customThemes: [...state.customThemes, theme] }));
    },
    deleteTheme(id: string) {
      commit(sanitizeSettings({ ...state, customThemes: state.customThemes.filter((t) => t.id !== id) }));
    },
    /** Re-reads storage, for when another window changed the settings. */
    reload() {
      state = load();
      listeners.forEach((fn) => fn());
    },
    reset() {
      commit(structuredClone(DEFAULT_SETTINGS));
    },
    clearLyricsCache(): number {
      const keys = storage.keys('soniq.lyrics.');
      keys.forEach((k) => storage.removeItem(k));
      return keys.length;
    },
  };
}

export const settingsStore = createSettingsStore(new LocalStorageStore());

export function useSettings(): Settings {
  return useSyncExternalStore(settingsStore.subscribe, settingsStore.get);
}
