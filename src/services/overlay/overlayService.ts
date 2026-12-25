import { errorText } from '../audio/audioService';
import { getSystemPrefs } from '../system/systemPrefs';
import type { OverlayPrefs } from './overlayPrefs';

export { errorText };

export interface MonitorInfo {
  index: number;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  scale: number;
  isPrimary: boolean;
}

async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke: tauriInvoke } = await import('@tauri-apps/api/core');
  return tauriInvoke<T>(cmd, args);
}

/** Gaming Mode pins the overlay in place and lets clicks pass through to the game. */
const toConfig = (p: OverlayPrefs) => {
  const gaming = getSystemPrefs().gamingMode;
  return {
    x: p.x, y: p.y, width: p.width, height: p.height,
    alwaysOnTop: p.alwaysOnTop, clickThrough: gaming || p.clickThrough, locked: gaming || p.locked,
  };
};

export const listMonitors = () => invoke<MonitorInfo[]>('overlay_list_monitors');
export const openOverlay = (p: OverlayPrefs) => invoke<void>('overlay_open', { config: toConfig(p) });
export const applyOverlay = (p: OverlayPrefs) => invoke<void>('overlay_apply', { config: toConfig(p) });
export const closeOverlay = () => invoke<void>('overlay_close');
export const isOverlayOpen = () => invoke<boolean>('overlay_is_open');
export const moveOverlayToMonitor = (index: number, width: number, height: number) =>
  invoke<void>('overlay_move_to_monitor', { index, width, height });
export const showMainWindow = () => invoke<void>('show_main_window');

export async function subscribeOverlayState(cb: (open: boolean) => void): Promise<() => void> {
  const { listen } = await import('@tauri-apps/api/event');
  return listen<boolean>('overlay-state', (e) => cb(e.payload));
}

export const openAmbient = (monitorIndex: number, alwaysOnTop: boolean) =>
  invoke<void>('ambient_open', { monitorIndex, alwaysOnTop });
export const closeAmbient = () => invoke<void>('ambient_close');
/** Lets the lighting window take the mouse and keyboard, or go back to click-through. */
export const setAmbientInteractive = (on: boolean) => invoke<void>('ambient_set_interactive', { on });
export const isAmbientOpen = () => invoke<boolean>('ambient_is_open');

export async function subscribeAmbientState(cb: (open: boolean) => void): Promise<() => void> {
  const { listen } = await import('@tauri-apps/api/event');
  return listen<boolean>('ambient-state', (e) => cb(e.payload));
}
