/**
 * Actions shared by the tray menu, keyboard shortcuts and the Settings page.
 * They run in the dashboard window, which stays alive (hidden) in the tray.
 */
import { loadAudioPrefs } from '../audio/audioPrefs';
import { getAudioStatus, setAudioConfig } from '../audio/audioService';
import { startAudio } from '../audio/audioStore';
import { loadOverlayPrefs } from '../overlay/overlayPrefs';
import {
  applyOverlay, closeAmbient, closeOverlay, isAmbientOpen, isOverlayOpen, openAmbient, openOverlay, showMainWindow,
} from '../overlay/overlayService';
import { loadAmbientPrefs } from '../visualizer/ambientPrefs';
import { getSystemPrefs, updateSystemPrefs } from './systemPrefs';

export async function toggleLyricsOverlay(): Promise<void> {
  if (await isOverlayOpen()) await closeOverlay();
  else await openOverlay(loadOverlayPrefs());
}

/** Shows or hides the desktop lighting, starting audio capture first if needed. */
export async function toggleLighting(): Promise<string | null> {
  if (await isAmbientOpen()) {
    await closeAmbient();
    return null;
  }
  if (!(await getAudioStatus()).capturing) {
    const err = await startAudio(loadAudioPrefs().deviceName);
    if (err) return err;
  }
  const prefs = loadAmbientPrefs();
  await openAmbient(prefs.monitor, prefs.alwaysOnTop);
  return null;
}

/** Saves Gaming Mode and re-applies it to everything already running. */
export async function setGamingMode(on: boolean): Promise<void> {
  updateSystemPrefs({ gamingMode: on });
  const audio = loadAudioPrefs();
  await setAudioConfig({ sensitivity: audio.sensitivity, smoothing: audio.smoothing, fps: audio.fps }).catch(() => undefined);
  if (await isOverlayOpen().catch(() => false)) await applyOverlay(loadOverlayPrefs()).catch(() => undefined);
}

export const toggleGamingMode = () => setGamingMode(!getSystemPrefs().gamingMode);

export const showDashboard = () => showMainWindow();
