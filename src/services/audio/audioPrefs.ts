import type { VisualizerMode } from '../visualizer/renderers';
import { LocalStorageStore, type KeyValueStore } from '../../utils/storage';

export const AUDIO_PREFS_KEY = 'soniq.audio.v1';

export interface AudioPrefs {
  deviceName: string | null;
  sensitivity: number;
  smoothing: number;
  fps: number;
  mode: VisualizerMode;
}

export const DEFAULT_AUDIO_PREFS: AudioPrefs = {
  deviceName: null, sensitivity: 1, smoothing: 0.6, fps: 60, mode: 'bars',
};

const MODES: VisualizerMode[] = ['bars', 'circular', 'waveform'];
const num = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;

export function sanitizeAudioPrefs(input: unknown): AudioPrefs {
  const d = DEFAULT_AUDIO_PREFS;
  if (!input || typeof input !== 'object') return { ...d };
  const r = input as Partial<AudioPrefs>;
  return {
    deviceName: typeof r.deviceName === 'string' && r.deviceName.length < 200 ? r.deviceName : null,
    sensitivity: num(r.sensitivity, 0.1, 4, d.sensitivity),
    smoothing: num(r.smoothing, 0, 0.95, d.smoothing),
    fps: Math.round(num(r.fps, 15, 120, d.fps)),
    mode: MODES.includes(r.mode as VisualizerMode) ? (r.mode as VisualizerMode) : d.mode,
  };
}

export function loadAudioPrefs(store: KeyValueStore = new LocalStorageStore()): AudioPrefs {
  const saved = store.getItem(AUDIO_PREFS_KEY);
  if (!saved) return { ...DEFAULT_AUDIO_PREFS };
  try {
    return sanitizeAudioPrefs(JSON.parse(saved));
  } catch {
    return { ...DEFAULT_AUDIO_PREFS };
  }
}

export function saveAudioPrefs(prefs: AudioPrefs, store: KeyValueStore = new LocalStorageStore()): void {
  store.setItem(AUDIO_PREFS_KEY, JSON.stringify(sanitizeAudioPrefs(prefs)));
}
