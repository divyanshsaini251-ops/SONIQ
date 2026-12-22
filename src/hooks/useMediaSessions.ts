import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchLyrics, type TrackQuery } from '../services/lyrics/lrclib';
import type { PlaybackSnapshot } from '../services/lyrics/sync';
import { getMediaSessions, pickActiveSession, subscribeMediaChanges, type MediaSession, type MediaStatus } from '../services/media/mediaService';
import { buildQuery } from '../services/media/normalize';
import type { ParsedLyrics } from '../types/lyrics';
import { LocalStorageStore } from '../utils/storage';

export type LyricsState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'found'; lyrics: ParsedLyrics; source: 'cache' | 'lrclib' }
  | { kind: 'none' }
  | { kind: 'instrumental' }
  | { kind: 'error'; message: string };

export interface NowPlaying {
  status: MediaStatus | null;
  session: MediaSession | null;
  selectedAppId: string | null;
  select: (appId: string | null) => void;
  lyrics: LyricsState;
  snapshot: PlaybackSnapshot | null;
}

const POLL_MS = 1000;
const cache = new LocalStorageStore();

/** Polls Windows media sessions and looks up lyrics for the active track. */
export function useNowPlaying(): NowPlaying {
  const [status, setStatus] = useState<MediaStatus | null>(null);
  const [snapshot, setSnapshot] = useState<PlaybackSnapshot | null>(null);
  const [selectedAppId, select] = useState<string | null>(null);
  const [lyrics, setLyrics] = useState<LyricsState>({ kind: 'idle' });
  const selectedRef = useRef<string | null>(null);

  useEffect(() => {
    selectedRef.current = selectedAppId;
  }, [selectedAppId]);

  useEffect(() => {
    let alive = true;
    const poll = async () => {
      const next = await getMediaSessions();
      if (!alive) return;
      setStatus(next);
      const s = next.kind === 'ready' ? pickActiveSession(next.sessions, selectedRef.current ?? undefined) : null;
      setSnapshot(s ? { position: s.positionSec, timestamp: performance.now(), playing: s.playing, rate: 1 } : null);
    };
    void poll();
    const id = window.setInterval(poll, POLL_MS);
    const off = subscribeMediaChanges(() => void poll());
    return () => {
      alive = false;
      window.clearInterval(id);
      off();
    };
  }, []);

  const session = useMemo(
    () => (status?.kind === 'ready' ? pickActiveSession(status.sessions, selectedAppId ?? undefined) : null),
    [status, selectedAppId],
  );

  // A string key means the lookup only reruns when the track actually changes.
  const queryKey = session ? JSON.stringify(buildQuery(session)) : 'null';

  useEffect(() => {
    const query = JSON.parse(queryKey) as TrackQuery | null;
    if (!query) {
      setLyrics({ kind: 'idle' });
      return;
    }
    let cancelled = false;
    setLyrics({ kind: 'loading' });
    fetchLyrics(query, cache)
      .then((res) => {
        if (cancelled) return;
        if (res.instrumental) setLyrics({ kind: 'instrumental' });
        else if (res.lyrics) setLyrics({ kind: 'found', lyrics: res.lyrics, source: res.source === 'cache' ? 'cache' : 'lrclib' });
        else setLyrics({ kind: 'none' });
      })
      .catch((e: unknown) => {
        if (!cancelled) setLyrics({ kind: 'error', message: e instanceof Error ? e.message : 'Lyrics lookup failed.' });
      });
    return () => {
      cancelled = true;
    };
  }, [queryKey]);

  return { status, session, selectedAppId, select, lyrics, snapshot };
}
