import { useSyncExternalStore } from 'react';
import type { AmbientSettings } from '../../types/ambient';
import { LocalStorageStore, type KeyValueStore } from '../../utils/storage';

export const SYSTEM_PREFS_KEY = 'soniq.system.v1';

export interface SystemPrefs {
  /** Caps frame rates and makes the lyrics overlay ignore the mouse. */
  gamingMode: boolean;
  /** Keyboard shortcuts (global on Windows, page-only on the web). */
  shortcuts: boolean;
  /** Closing the dashboard keeps SONIQ running in the tray (Windows). */
  closeToTray: boolean;
}

export const DEFAULT_SYSTEM_PREFS: SystemPrefs = { gamingMode: false, shortcuts: true, closeToTray: true };

/** Gaming Mode limits. Lower numbers leave more GPU for the game. */
export const GAMING_FPS = 30;
export const GAMING_RENDER_SCALE = 0.5;

const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);

export function sanitizeSystemPrefs(input: unknown): SystemPrefs {
  const d = DEFAULT_SYSTEM_PREFS;
  if (!input || typeof input !== 'object') return { ...d };
  const r = input as Partial<SystemPrefs>;
  return {
    gamingMode: bool(r.gamingMode, d.gamingMode),
    shortcuts: bool(r.shortcuts, d.shortcuts),
    closeToTray: bool(r.closeToTray, d.closeToTray),
  };
}

export function loadSystemPrefs(store: KeyValueStore = new LocalStorageStore()): SystemPrefs {
  const saved = store.getItem(SYSTEM_PREFS_KEY);
  if (!saved) return { ...DEFAULT_SYSTEM_PREFS };
  try {
    return sanitizeSystemPrefs(JSON.parse(saved));
  } catch {
    return { ...DEFAULT_SYSTEM_PREFS };
  }
}

/** Lighting settings with Gaming Mode's frame-rate and resolution caps applied. */
export function withGamingLimits(s: AmbientSettings, gaming: boolean): AmbientSettings {
  if (!gaming) return s;
  return { ...s, fps: Math.min(s.fps, GAMING_FPS), renderScale: Math.min(s.renderScale, GAMING_RENDER_SCALE) };
}

export function capFps(fps: number, gaming: boolean): number {
  return gaming ? Math.min(fps, GAMING_FPS) : fps;
}

let current = loadSystemPrefs();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());

// Overlay windows share localStorage; storage events keep every window in step.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== SYSTEM_PREFS_KEY) return;
    current = loadSystemPrefs();
    notify();
  });
}

export const getSystemPrefs = () => current;

export function updateSystemPrefs(patch: Partial<SystemPrefs>): SystemPrefs {
  current = sanitizeSystemPrefs({ ...current, ...patch });
  new LocalStorageStore().setItem(SYSTEM_PREFS_KEY, JSON.stringify(current));
  notify();
  return current;
}

export function subscribeSystemPrefs(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function useSystemPrefs(): SystemPrefs {
  return useSyncExternalStore(subscribeSystemPrefs, getSystemPrefs);
}
