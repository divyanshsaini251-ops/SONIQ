import { clampToDuration, parseLrc } from './lrc';
import type { ParsedLyrics } from '../../types/lyrics';
import type { KeyValueStore } from '../../utils/storage';

const BASE = 'https://lrclib.net/api';

export interface TrackQuery {
  title: string;
  artist: string;
  album?: string;
  /** Duration in seconds. */
  duration?: number;
}

export interface LyricsResult {
  lyrics: ParsedLyrics | null;
  source: 'cache' | 'lrclib' | 'none';
  instrumental: boolean;
}

export interface LrclibRecord {
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
  instrumental?: boolean;
  duration?: number;
}

export type Fetcher = (url: string) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export function cacheKey(q: TrackQuery): string {
  const norm = (s: string) => s.trim().toLowerCase();
  return `soniq.lyrics.v1:${norm(q.artist)}|${norm(q.title)}|${Math.round(q.duration ?? 0)}`;
}

function toResult(rec: LrclibRecord, source: 'cache' | 'lrclib', duration?: number): LyricsResult {
  if (rec.instrumental) return { lyrics: null, source, instrumental: true };
  const text = rec.syncedLyrics || rec.plainLyrics;
  if (!text) return { lyrics: null, source: 'none', instrumental: false };
  const parsed = parseLrc(text);
  return { lyrics: duration ? clampToDuration(parsed, duration) : parsed, source, instrumental: false };
}

/** Prefers synced results whose duration is closest to the playing track. */
export function pickBest(list: LrclibRecord[], duration?: number): LrclibRecord | null {
  if (!Array.isArray(list) || list.length === 0) return null;
  const score = (r: LrclibRecord) => {
    const unsynced = r.syncedLyrics ? 0 : 1000;
    const diff = duration && r.duration ? Math.abs(r.duration - duration) : 0;
    return unsynced + diff;
  };
  return [...list].sort((a, b) => score(a) - score(b))[0];
}

/**
 * Looks up lyrics on LRCLIB (https://lrclib.net) and caches the result locally.
 * Only title, artist, album and duration are sent. Check LRCLIB's current API
 * docs and usage terms before shipping.
 */
export async function fetchLyrics(
  q: TrackQuery,
  store: KeyValueStore,
  fetcher: Fetcher = (url) => fetch(url),
): Promise<LyricsResult> {
  const key = cacheKey(q);
  const cached = store.getItem(key);
  if (cached) {
    try {
      return toResult(JSON.parse(cached) as LrclibRecord, 'cache', q.duration);
    } catch {
      store.removeItem(key);
    }
  }

  const exactParams = new URLSearchParams({ track_name: q.title, artist_name: q.artist });
  if (q.album) exactParams.set('album_name', q.album);
  if (q.duration) exactParams.set('duration', String(Math.round(q.duration)));

  let record: LrclibRecord | null = null;
  const exact = await fetcher(`${BASE}/get?${exactParams}`);
  if (exact.ok) {
    record = (await exact.json()) as LrclibRecord;
  } else if (exact.status === 404) {
    const searchParams = new URLSearchParams({ track_name: q.title, artist_name: q.artist });
    const search = await fetcher(`${BASE}/search?${searchParams}`);
    if (search.ok) record = pickBest((await search.json()) as LrclibRecord[], q.duration);
  } else {
    throw new Error(`LRCLIB request failed (${exact.status}).`);
  }

  if (!record) return { lyrics: null, source: 'none', instrumental: false };
  store.setItem(key, JSON.stringify(record));
  return toResult(record, 'lrclib', q.duration);
}
