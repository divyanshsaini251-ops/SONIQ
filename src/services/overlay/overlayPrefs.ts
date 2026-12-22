import { LocalStorageStore, type KeyValueStore } from '../../utils/storage';

export const OVERLAY_PREFS_KEY = 'soniq.overlay.v1';

/** Sizes and positions are physical pixels, matching the native window. */
export interface OverlayPrefs {
  x: number | null;
  y: number | null;
  width: number;
  height: number;
  opacity: number;
  alwaysOnTop: boolean;
  clickThrough: boolean;
  locked: boolean;
}

export const DEFAULT_OVERLAY_PREFS: OverlayPrefs = {
  x: null, y: null, width: 1100, height: 260, opacity: 100, alwaysOnTop: true, clickThrough: false, locked: false,
};

const clampInt = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.min(max, Math.max(min, v))) : fallback;
const coord = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 100_000 ? Math.round(v) : null;
const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);

export function sanitizeOverlayPrefs(input: unknown): OverlayPrefs {
  const d = DEFAULT_OVERLAY_PREFS;
  if (!input || typeof input !== 'object') return { ...d };
  const r = input as Partial<OverlayPrefs>;
  return {
    x: coord(r.x),
    y: coord(r.y),
    width: clampInt(r.width, 300, 4000, d.width),
    height: clampInt(r.height, 100, 1500, d.height),
    opacity: clampInt(r.opacity, 20, 100, d.opacity),
    alwaysOnTop: bool(r.alwaysOnTop, d.alwaysOnTop),
    clickThrough: bool(r.clickThrough, d.clickThrough),
    locked: bool(r.locked, d.locked),
  };
}

/**
 * Loads saved overlay settings. Click-through is never restored, so a fresh
 * launch can never leave you with an overlay you cannot interact with.
 */
export function loadOverlayPrefs(store: KeyValueStore = new LocalStorageStore()): OverlayPrefs {
  const saved = store.getItem(OVERLAY_PREFS_KEY);
  let prefs = { ...DEFAULT_OVERLAY_PREFS };
  if (saved) {
    try {
      prefs = sanitizeOverlayPrefs(JSON.parse(saved));
    } catch {
      /* fall back to defaults */
    }
  }
  return { ...prefs, clickThrough: false };
}

export function saveOverlayPrefs(prefs: OverlayPrefs, store: KeyValueStore = new LocalStorageStore()): void {
  store.setItem(OVERLAY_PREFS_KEY, JSON.stringify(sanitizeOverlayPrefs(prefs)));
}

/** Saves window position/size changes without touching other settings. */
export function patchOverlayGeometry(
  patch: Partial<Pick<OverlayPrefs, 'x' | 'y' | 'width' | 'height'>>,
  store: KeyValueStore = new LocalStorageStore(),
): void {
  saveOverlayPrefs({ ...loadOverlayPrefs(store), ...patch }, store);
}
