import { useSyncExternalStore } from 'react';
import type { AudioFrame, AudioStatus } from '../../types/audio';
import { errorText, getAudioStatus, startCapture, stopCapture, subscribeFrames, subscribeStatus } from './audioService';

export interface AudioSnapshot extends AudioStatus {
  /** Last capture error, kept after capture stops so the UI can explain why. */
  lastError: string | null;
}

let snapshot: AudioSnapshot = { capturing: false, device: null, sampleRate: 0, error: null, lastError: null };
let latest: AudioFrame | null = null;
const listeners = new Set<() => void>();

function setStatus(s: AudioStatus) {
  snapshot = { ...s, lastError: s.error ?? (s.capturing ? null : snapshot.lastError) };
  if (!s.capturing) latest = null;
  listeners.forEach((fn) => fn());
}

/** Latest analysed frame. Read from animation loops; changes never re-render React. */
export const getLatestFrame = () => latest;

export function useAudioStatus(): AudioSnapshot {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => snapshot,
  );
}

/** Subscribes to native audio events. Returns an unsubscribe function. */
export async function initAudio(): Promise<() => void> {
  try {
    const offFrame = await subscribeFrames((f) => {
      latest = f;
    });
    const offStatus = await subscribeStatus((s) => {
      setStatus(s);
      // A stream error (for example an unplugged device) leaves threads running; clean up.
      if (s.error && !s.capturing) void stopCapture().then(() => undefined, () => undefined);
    });
    setStatus(await getAudioStatus());
    return () => {
      offFrame();
      offStatus();
    };
  } catch {
    return () => undefined;
  }
}

/** Returns an error message, or null on success. */
export async function startAudio(device: string | null): Promise<string | null> {
  try {
    setStatus(await startCapture(device));
    return null;
  } catch (e) {
    const message = errorText(e, 'Could not start audio capture.');
    setStatus({ capturing: false, device: null, sampleRate: 0, error: message });
    return message;
  }
}

export async function stopAudio(): Promise<void> {
  try {
    setStatus(await stopCapture());
  } catch {
    /* already stopped */
  }
}
