import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { NowPlaying } from './useMediaSessions';
import { controlMedia, type MediaAction } from '../services/media/mediaService';
import { IS_DESKTOP } from '../services/platform';
import { showDashboard, toggleGamingMode, toggleLighting, toggleLyricsOverlay } from '../services/system/actions';
import { registerShortcuts, type Shortcut, type ShortcutId } from '../services/system/shortcuts';
import { useSystemPrefs } from '../services/system/systemPrefs';

// Shortcuts another app already owns, shown on the Settings page.
let taken: Shortcut[] = [];
const takenListeners = new Set<() => void>();
function setTaken(next: Shortcut[]) {
  taken = next;
  takenListeners.forEach((fn) => fn());
}
export function useTakenShortcuts(): Shortcut[] {
  return useSyncExternalStore((fn) => {
    takenListeners.add(fn);
    return () => takenListeners.delete(fn);
  }, () => taken);
}

/** Dashboard only: wires the tray menu, keyboard shortcuts and close-to-tray. */
export function useSystemIntegration(np: NowPlaying): void {
  const prefs = useSystemPrefs();
  const sessionRef = useRef(np.session);
  useEffect(() => {
    sessionRef.current = np.session;
  }, [np.session]);

  const runRef = useRef((id: ShortcutId | string) => {
    const media = (action: MediaAction) => {
      const s = sessionRef.current;
      if (s) void controlMedia(s.appId, action);
    };
    switch (id) {
      case 'playPause': return media('playPause');
      case 'next': return media('next');
      case 'previous': return media('previous');
      case 'lyrics': return void toggleLyricsOverlay().catch(() => undefined);
      case 'lighting': return void toggleLighting().catch(() => undefined);
      case 'gaming': return void toggleGamingMode();
      case 'show': return void showDashboard().catch(() => undefined);
    }
  });

  // Keyboard shortcuts follow the on/off setting.
  useEffect(() => {
    if (!prefs.shortcuts) {
      setTaken([]);
      return;
    }
    let off: (() => void) | undefined;
    let alive = true;
    registerShortcuts((id) => runRef.current(id)).then(
      (r) => {
        if (alive) {
          off = r.off;
          setTaken(r.taken);
        } else {
          r.off();
        }
      },
      () => undefined,
    );
    return () => {
      alive = false;
      off?.();
    };
  }, [prefs.shortcuts]);

  // The tray menu asks the dashboard to run actions.
  useEffect(() => {
    if (!IS_DESKTOP) return;
    let off: (() => void) | undefined;
    let alive = true;
    import('@tauri-apps/api/event')
      .then(({ listen }) => listen<string>('tray-action', (e) => runRef.current(e.payload)))
      .then((fn) => (alive ? (off = fn) : fn()), () => undefined);
    return () => {
      alive = false;
      off?.();
    };
  }, []);

  // Tell the native side whether closing the window should quit.
  useEffect(() => {
    if (!IS_DESKTOP) return;
    void import('@tauri-apps/api/core')
      .then(({ invoke }) => invoke('system_set_close_to_tray', { enabled: prefs.closeToTray }))
      .catch(() => undefined);
  }, [prefs.closeToTray]);
}
