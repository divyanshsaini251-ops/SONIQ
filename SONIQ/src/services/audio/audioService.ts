import type { AudioConfig, AudioDevice, AudioFrame, AudioStatus } from '../../types/audio';

export function errorText(err: unknown, fallback: string): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'string' && err) return err;
  return fallback;
}

async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke: tauriInvoke } = await import('@tauri-apps/api/core');
  return tauriInvoke<T>(cmd, args);
}

export const listAudioDevices = () => invoke<AudioDevice[]>('audio_list_devices');
export const startCapture = (device: string | null) => invoke<AudioStatus>('audio_start', { device });
export const stopCapture = () => invoke<AudioStatus>('audio_stop');
export const getAudioStatus = () => invoke<AudioStatus>('audio_status');
export const setAudioConfig = (c: AudioConfig) => invoke<void>('audio_set_config', { ...c });

export async function subscribeFrames(cb: (f: AudioFrame) => void): Promise<() => void> {
  const { listen } = await import('@tauri-apps/api/event');
  return listen<AudioFrame>('audio-frame', (e) => cb(e.payload));
}

export async function subscribeStatus(cb: (s: AudioStatus) => void): Promise<() => void> {
  const { listen } = await import('@tauri-apps/api/event');
  return listen<AudioStatus>('audio-status', (e) => cb(e.payload));
}
