/**
 * Keyboard shortcuts. On Windows they are global (they work while a game or
 * another app has focus); in the browser they work while the page is focused.
 */
import { IS_DESKTOP } from '../platform';

export type ShortcutId = 'playPause' | 'next' | 'previous' | 'lyrics' | 'lighting' | 'gaming' | 'show';

export interface Shortcut {
  id: ShortcutId;
  label: string;
  /** Tauri accelerator string. */
  accelerator: string;
  /** KeyboardEvent.code used by the web build. */
  code: string;
  desktopOnly?: boolean;
}

export const SHORTCUTS: Shortcut[] = [
  { id: 'playPause', label: 'Play / pause', accelerator: 'Control+Alt+Space', code: 'Space' },
  { id: 'next', label: 'Next track', accelerator: 'Control+Alt+ArrowRight', code: 'ArrowRight' },
  { id: 'previous', label: 'Previous track', accelerator: 'Control+Alt+ArrowLeft', code: 'ArrowLeft' },
  { id: 'lyrics', label: 'Show / hide lyrics overlay', accelerator: 'Control+Alt+L', code: 'KeyL', desktopOnly: true },
  { id: 'lighting', label: 'Show / hide lighting', accelerator: 'Control+Alt+A', code: 'KeyA', desktopOnly: true },
  { id: 'gaming', label: 'Gaming Mode on / off', accelerator: 'Control+Alt+G', code: 'KeyG' },
  { id: 'show', label: 'Open SONIQ', accelerator: 'Control+Alt+S', code: 'KeyS', desktopOnly: true },
];

export const availableShortcuts = () => SHORTCUTS.filter((s) => IS_DESKTOP || !s.desktopOnly);

/** "Control+Alt+ArrowRight" → "Ctrl + Alt + →" */
export function shortcutLabel(accelerator: string): string {
  const names: Record<string, string> = { Control: 'Ctrl', ArrowRight: '→', ArrowLeft: '←' };
  return accelerator.split('+').map((k) => names[k] ?? k).join(' + ');
}

/** Which shortcut a key press matches in the web build, if any. */
export function matchKey(e: Pick<KeyboardEvent, 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey' | 'code'>): ShortcutId | null {
  if (!e.ctrlKey || !e.altKey || e.shiftKey || e.metaKey) return null;
  return availableShortcuts().find((s) => s.code === e.code)?.id ?? null;
}

/**
 * Registers the shortcuts and calls `onShortcut` when one is pressed.
 * Resolves to the shortcuts another app already owns (these are skipped) and
 * an unregister function.
 */
export async function registerShortcuts(onShortcut: (id: ShortcutId) => void): Promise<{ taken: Shortcut[]; off: () => void }> {
  if (!IS_DESKTOP) {
    const onKey = (e: KeyboardEvent) => {
      const id = matchKey(e);
      if (!id) return;
      e.preventDefault();
      onShortcut(id);
    };
    window.addEventListener('keydown', onKey);
    return { taken: [], off: () => window.removeEventListener('keydown', onKey) };
  }

  const gs = await import('@tauri-apps/plugin-global-shortcut');
  await gs.unregisterAll().catch(() => undefined);
  const taken: Shortcut[] = [];
  for (const s of SHORTCUTS) {
    try {
      await gs.register(s.accelerator, (e) => {
        if (e.state === 'Pressed') onShortcut(s.id);
      });
    } catch {
      taken.push(s);
    }
  }
  return { taken, off: () => void gs.unregisterAll().catch(() => undefined) };
}
