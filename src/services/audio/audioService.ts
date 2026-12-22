import type { AudioConfig, AudioDevice, AudioFrame, AudioStatus } from '../../types/audio';
import { IS_DESKTOP } from '../platform';
import { capFps, getSystemPrefs } from '../system/systemPrefs';
import * as web from './webAudio';

export function errorText(err: unknown, fallback: string): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'string' && err) return err;
  return fallback;
}

async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke: tauriInvoke } = await import('@tauri-apps/api/core');
  return tauriInvoke<T>(cmd, args);
}

// Desktop: WASAPI loopback in Rust. Web: Web Audio in the page (see webAudio.ts).
export const listAudioDevices = (): Promise<AudioDevice[]> =>
  IS_DESKTOP ? invoke<AudioDevice[]>('audio_list_devices') : Promise.resolve(web.listWebSources());
export const startCapture = (device: string | null) =>
  IS_DESKTOP ? invoke<AudioStatus>('audio_start', { device }) : web.startWebCapture(device);
export const stopCapture = () => (IS_DESKTOP ? invoke<AudioStatus>('audio_stop') : web.stopWebCapture());
export const getAudioStatus = () => (IS_DESKTOP ? invoke<AudioStatus>('audio_status') : web.getWebStatus());
export const setAudioConfig = (config: AudioConfig) => {
  // Gaming Mode also slows the analysis itself, not just the drawing.
  const c = { ...config, fps: capFps(config.fps, getSystemPrefs().gamingMode) };
  return IS_DESKTOP ? invoke<void>('audio_set_config', { ...c }) : web.setWebConfig(c);
};

export async function subscribeFrames(cb: (f: AudioFrame) => void): Promise<() => void> {
  if (!IS_DESKTOP) return web.subscribeWebFrames(cb);
  const { listen } = await import('@tauri-apps/api/event');
  return listen<AudioFrame>('audio-frame', (e) => cb(e.payload));
}

export async function subscribeStatus(cb: (s: AudioStatus) => void): Promise<() => void> {
  if (!IS_DESKTOP) return web.subscribeWebStatus(cb);
  const { listen } = await import('@tauri-apps/api/event');
  return listen<AudioStatus>('audio-status', (e) => cb(e.payload));
}
