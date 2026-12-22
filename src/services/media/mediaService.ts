import { IS_DESKTOP } from '../platform';
import * as player from './webPlayer';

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

/** Desktop: real GSMTC sessions from Windows. Web: the built-in player. */
export async function getMediaSessions(): Promise<MediaStatus> {
  if (!IS_DESKTOP) {
    const s = player.getPlayerSession();
    return { kind: 'ready', sessions: s ? [s] : [] };
  }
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
  if (appId === player.WEB_PLAYER_ID) return player.control(action, positionSec);
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    return await invoke<boolean>('media_control', { appId, action, positionSec });
  } catch {
    return false;
  }
}

/** Cover image (data or object URL) for a session's current track, or null. */
export async function getArtwork(appId: string): Promise<string | null> {
  if (appId === player.WEB_PLAYER_ID) return player.getPlayerArtwork();
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    return (await invoke<string | null>('media_get_artwork', { appId })) ?? null;
  } catch {
    return null;
  }
}

/** Calls `fn` when playback changes without waiting for the next poll (web player only). */
export function subscribeMediaChanges(fn: () => void): () => void {
  return IS_DESKTOP ? () => undefined : player.subscribePlayer(fn);
}

/** Preferred session first, then whichever is playing, then the first one. */
export function pickActiveSession(sessions: MediaSession[], preferredAppId?: string): MediaSession | null {
  const preferred = preferredAppId ? sessions.find((s) => s.appId === preferredAppId) : undefined;
  return preferred ?? sessions.find((s) => s.playing) ?? sessions[0] ?? null;
}
