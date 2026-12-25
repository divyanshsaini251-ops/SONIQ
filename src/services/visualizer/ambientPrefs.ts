import type { AmbientMode, AmbientPrefs, AmbientPreset, AmbientSettings } from '../../types/ambient';
import { LocalStorageStore, type KeyValueStore } from '../../utils/storage';
import { BASE_SETTINGS, BUILTIN_PRESETS } from './ambientPresets';

export const AMBIENT_PREFS_KEY = 'soniq.ambient.v1';
const MODES: AmbientMode[] = ['aurora', 'edge', 'pulse', 'particles', 'screen', 'album', 'concert'];
const HEX = /^#[0-9a-fA-F]{6}$/;
const MAX_CUSTOM_PRESETS = 30;

const num = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
const hex = (v: unknown, fallback: string) => (typeof v === 'string' && HEX.test(v) ? v : fallback);

export function sanitizeAmbientSettings(input: unknown): AmbientSettings {
  const d = BASE_SETTINGS;
  const r = (input && typeof input === 'object' ? input : {}) as Partial<AmbientSettings>;
  return {
    mode: MODES.includes(r.mode as AmbientMode) ? (r.mode as AmbientMode) : d.mode,
    primary: hex(r.primary, d.primary),
    secondary: hex(r.secondary, d.secondary),
    accent: hex(r.accent, d.accent),
    intensity: num(r.intensity, 0, 100, d.intensity),
    opacity: num(r.opacity, 10, 100, d.opacity),
    speed: num(r.speed, 0.2, 3, d.speed),
    blur: num(r.blur, 0, 60, d.blur),
    glow: num(r.glow, 0, 100, d.glow),
    sensitivity: num(r.sensitivity, 0.2, 3, d.sensitivity),
    bassResponse: num(r.bassResponse, 0, 2, d.bassResponse),
    midResponse: num(r.midResponse, 0, 2, d.midResponse),
    trebleResponse: num(r.trebleResponse, 0, 2, d.trebleResponse),
    smoothing: num(r.smoothing, 0, 0.95, d.smoothing),
    fps: Math.round(num(r.fps, 15, 60, d.fps)),
    renderScale: num(r.renderScale, 0.3, 1, d.renderScale),
    blackout: typeof r.blackout === 'boolean' ? r.blackout : d.blackout,
    beatOffset: num(r.beatOffset, -200, 200, d.beatOffset),
    edgeWidth: num(r.edgeWidth, 20, 400, d.edgeWidth),
  };
}

export const DEFAULT_AMBIENT_PREFS: AmbientPrefs = {
  settings: { ...BASE_SETTINGS }, customPresets: [], monitor: 0, alwaysOnTop: true,
};

export function sanitizeAmbientPrefs(input: unknown): AmbientPrefs {
  if (!input || typeof input !== 'object') return structuredClone(DEFAULT_AMBIENT_PREFS);
  const r = input as Partial<AmbientPrefs>;
  const customPresets: AmbientPreset[] = Array.isArray(r.customPresets)
    ? r.customPresets
        .filter((p): p is AmbientPreset => !!p && typeof p.id === 'string' && typeof p.name === 'string')
        .slice(0, MAX_CUSTOM_PRESETS)
        .map((p) => ({ id: p.id, name: p.name.slice(0, 40), settings: sanitizeAmbientSettings(p.settings) }))
    : [];
  return {
    settings: sanitizeAmbientSettings(r.settings),
    customPresets,
    monitor: Math.round(num(r.monitor, 0, 16, 0)),
    alwaysOnTop: typeof r.alwaysOnTop === 'boolean' ? r.alwaysOnTop : true,
  };
}

export function loadAmbientPrefs(store: KeyValueStore = new LocalStorageStore()): AmbientPrefs {
  const saved = store.getItem(AMBIENT_PREFS_KEY);
  if (!saved) return structuredClone(DEFAULT_AMBIENT_PREFS);
  try {
    return sanitizeAmbientPrefs(JSON.parse(saved));
  } catch {
    return structuredClone(DEFAULT_AMBIENT_PREFS);
  }
}

export function saveAmbientPrefs(prefs: AmbientPrefs, store: KeyValueStore = new LocalStorageStore()): void {
  store.setItem(AMBIENT_PREFS_KEY, JSON.stringify(sanitizeAmbientPrefs(prefs)));
}

export const allPresets = (prefs: AmbientPrefs): AmbientPreset[] => [...BUILTIN_PRESETS, ...prefs.customPresets];

export function applyPreset(prefs: AmbientPrefs, id: string): AmbientPrefs {
  const preset = allPresets(prefs).find((p) => p.id === id);
  return preset ? { ...prefs, settings: { ...preset.settings } } : prefs;
}

export function updateSettings(prefs: AmbientPrefs, patch: Partial<AmbientSettings>): AmbientPrefs {
  return { ...prefs, settings: sanitizeAmbientSettings({ ...prefs.settings, ...patch }) };
}

export function saveCustomPreset(prefs: AmbientPrefs, name: string): AmbientPrefs {
  if (prefs.customPresets.length >= MAX_CUSTOM_PRESETS) return prefs;
  const preset: AmbientPreset = {
    id: `custom-${Date.now().toString(36)}-${prefs.customPresets.length}`,
    name: name.trim().slice(0, 40) || 'My preset',
    settings: { ...prefs.settings },
  };
  return { ...prefs, customPresets: [...prefs.customPresets, preset] };
}

export function deleteCustomPreset(prefs: AmbientPrefs, id: string): AmbientPrefs {
  return { ...prefs, customPresets: prefs.customPresets.filter((p) => p.id !== id) };
}

/** The preset whose settings exactly match the current ones, if any. */
export function matchingPresetId(prefs: AmbientPrefs): string | null {
  const current = JSON.stringify(sanitizeAmbientSettings(prefs.settings));
  return allPresets(prefs).find((p) => JSON.stringify(sanitizeAmbientSettings(p.settings)) === current)?.id ?? null;
}
