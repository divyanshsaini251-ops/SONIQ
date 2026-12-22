import { useEffect, useState } from 'react';
import { getArtwork, type MediaSession } from '../services/media/mediaService';

const cache = new Map<string, string | null>();
const MAX_CACHED = 30;
/** Apps such as Spotify publish the cover a moment after the title, so retry once. */
const RETRY_MS = 1500;

/** Cover image for the playing track, fetched once per track. */
export function useArtwork(session: MediaSession | null): string | null {
  const key = session ? `${session.appId}|${session.title}|${session.artist}|${session.album}` : null;
  const appId = session?.appId ?? null;
  const [art, setArt] = useState<string | null>(null);

  useEffect(() => {
    if (!key || !appId) {
      setArt(null);
      return;
    }
    if (cache.has(key)) {
      setArt(cache.get(key) ?? null);
      return;
    }
    let cancelled = false;
    let timer = 0;
    const load = async (retry: boolean) => {
      const url = await getArtwork(appId);
      if (cancelled) return;
      if (!url && retry) {
        timer = window.setTimeout(() => void load(false), RETRY_MS);
        return;
      }
      // Only cache Windows images: the web player's object URLs are freed when its queue changes.
      if (!url || url.startsWith('data:')) {
        if (cache.size >= MAX_CACHED) cache.delete(cache.keys().next().value as string);
        cache.set(key, url);
      }
      setArt(url);
    };
    setArt(null);
    void load(true);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [key, appId]);

  return art;
}
