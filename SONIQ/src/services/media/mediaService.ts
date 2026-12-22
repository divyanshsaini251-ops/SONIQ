export interface MediaSession {
  appId: string;
  title: string;
  artist: string;
  album: string;
  durationSec: number;
  positionSec: number;
  playing: boolean;
  canPlay: boolean;
  canPause: boolean;
  canNext: boolean;
  canPrevious: boolean;
  canSeek: boolean;
}

export type MediaStatus =
  | { kind: 'unavailable'; reason: string }
  | { kind: 'ready'; sessions: MediaSession[] };

export type MediaAction = 'playPause' | 'next' | 'previous' | 'seek';

function errorText(err: unknown, fallback: string): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'string' && err) return err;
  return fallback;
}

/** Asks the native layer for real GSMTC sessions. */
export async function getMediaSessions(): Promise<MediaStatus> {
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    const sessions = await invoke<MediaSession[]>('media_get_sessions');
    return { kind: 'ready', sessions };
  } catch (err) {
    return { kind: 'unavailable', reason: errorText(err, 'Media detection is not available.') };
  }
}

/** Sends a playback command. Resolves to whether the app accepted it. */
export async function controlMedia(appId: string, action: MediaAction, positionSec?: number): Promise<boolean> {
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    return await invoke<boolean>('media_control', { appId, action, positionSec });
  } catch {
    return false;
  }
}

/** Preferred session first, then whichever is playing, then the first one. */
export function pickActiveSession(sessions: MediaSession[], preferredAppId?: string): MediaSession | null {
  const preferred = preferredAppId ? sessions.find((s) => s.appId === preferredAppId) : undefined;
  return preferred ?? sessions.find((s) => s.playing) ?? sessions[0] ?? null;
}
