import { useEffect, useRef, useState } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { LayoutDashboard, Lock, Unlock, X } from 'lucide-react';
import { LyricsView } from '../components/LyricsView';
import { useLivePosition } from '../hooks/useLivePosition';
import { useNowPlaying, type NowPlaying } from '../hooks/useMediaSessions';
import { applyOffset } from '../services/lyrics/sync';
import {
  loadOverlayPrefs, OVERLAY_PREFS_KEY, patchOverlayGeometry, saveOverlayPrefs, type OverlayPrefs,
} from '../services/overlay/overlayPrefs';
import { applyOverlay, closeOverlay, showMainWindow } from '../services/overlay/overlayService';
import { SETTINGS_KEY, settingsStore, useSettings } from '../stores/settings';

function hint(np: NowPlaying): string | null {
  if (!np.session) return null;
  switch (np.lyrics.kind) {
    case 'loading': return 'Finding lyrics…';
    case 'none': return 'No lyrics found';
    case 'error': return 'Lyrics lookup failed';
    case 'instrumental': return 'Instrumental';
    case 'found': return np.lyrics.lyrics.synced ? null : 'No synced lyrics for this track';
    default: return np.session.title ? null : 'This app shares no track info';
  }
}

/** Keeps this window's settings and saved geometry in step with the dashboard. */
function useOverlaySync(): OverlayPrefs {
  const [prefs, setPrefs] = useState<OverlayPrefs>(() => loadOverlayPrefs());
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === SETTINGS_KEY) settingsStore.reload();
      if (e.key === OVERLAY_PREFS_KEY) setPrefs(loadOverlayPrefs());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  return prefs;
}

function useGeometrySaver() {
  const timer = useRef<number>();
  useEffect(() => {
    let win: ReturnType<typeof getCurrentWindow>;
    try {
      win = getCurrentWindow();
    } catch {
      return;
    }
    const later = (fn: () => void) => {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(fn, 400);
    };
    const moved = win.onMoved(({ payload }) => later(() => patchOverlayGeometry({ x: payload.x, y: payload.y })));
    const resized = win.onResized(({ payload }) => later(() => patchOverlayGeometry({ width: payload.width, height: payload.height })));
    return () => {
      window.clearTimeout(timer.current);
      void moved.then((off) => off());
      void resized.then((off) => off());
    };
  }, []);
}

export function LyricsOverlay() {
  const np = useNowPlaying();
  const { lyrics: s } = useSettings();
  const prefs = useOverlaySync();
  const [hover, setHover] = useState(false);
  const live = useLivePosition(np.snapshot, np.session?.durationSec ?? 0);
  useGeometrySaver();

  const synced = np.lyrics.kind === 'found' && np.lyrics.lyrics.synced ? np.lyrics.lyrics : null;
  const message = hint(np);

  function toggleLock() {
    const next = { ...prefs, locked: !prefs.locked };
    saveOverlayPrefs(next);
    void applyOverlay(next).catch(() => undefined);
    // Storage events only reach other windows, so update this one directly.
    window.dispatchEvent(new StorageEvent('storage', { key: OVERLAY_PREFS_KEY }));
  }

  return (
    <div className={`overlay-root${hover ? ' hover' : ''}`} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      {!prefs.locked && <div className="overlay-drag" data-tauri-drag-region />}
      <div className="overlay-content" style={{ opacity: prefs.opacity / 100 }}>
        {synced ? (
          <LyricsView lines={synced.lines} position={applyOffset(live, s.offsetMs)} settings={s} />
        ) : (
          <div className="overlay-hint">{message ?? (hover ? 'Play music to see lyrics' : '')}</div>
        )}
      </div>
      <div className="overlay-toolbar" aria-label="Overlay controls">
        <button className="icon-btn" title={prefs.locked ? 'Unlock position' : 'Lock position'} onClick={toggleLock}>
          {prefs.locked ? <Lock size={14} /> : <Unlock size={14} />}
        </button>
        <button className="icon-btn" title="Open dashboard" onClick={() => void showMainWindow().catch(() => undefined)}><LayoutDashboard size={14} /></button>
        <button className="icon-btn" title="Close overlay" onClick={() => void closeOverlay().catch(() => undefined)}><X size={14} /></button>
      </div>
    </div>
  );
}
