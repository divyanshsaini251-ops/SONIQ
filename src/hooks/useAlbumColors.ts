import { useEffect, useState } from 'react';
import { getArtwork, getMediaSessions, pickActiveSession } from '../services/media/mediaService';
import type { AmbientSettings } from '../types/ambient';

type Colors = Pick<AmbientSettings, 'primary' | 'secondary' | 'accent'>;

const SAMPLE = 32;
const POLL_MS = 2000;
/** Players often publish the art a moment after the title, so read it a few times. */
const READS_PER_TRACK = 3;

/** Picks three frequent, vivid and distinct colours from RGBA pixels. */
export function pickColors(d: ArrayLike<number>): Colors | null {
  const bins = new Map<number, { rgb: number[]; score: number }>();
  for (let i = 0; i + 3 < d.length; i += 4) {
    const rgb = [d[i], d[i + 1], d[i + 2]];
    const max = Math.max(...rgb);
    const score = 0.05 + ((max - Math.min(...rgb)) / 255) * (max / 255);
    const key = ((rgb[0] >> 6) << 4) | ((rgb[1] >> 6) << 2) | (rgb[2] >> 6);
    const bin = bins.get(key);
    if (bin) bin.score += score;
    else bins.set(key, { rgb, score });
  }
  if (!bins.size) return null;
  const top = [...bins.values()].sort((a, b) => b.score - a.score).slice(0, 3);
  const [a, b = a, c = b] = top.map(({ rgb }) => {
    // Brighten dark colours so they still read as light.
    const k = 220 / Math.max(60, ...rgb);
    return '#' + rgb.map((v) => Math.min(255, Math.round(v * k)).toString(16).padStart(2, '0')).join('');
  });
  return { primary: a, secondary: b, accent: c };
}

async function extract(url: string): Promise<Colors | null> {
  // An <img> rather than fetch(): the app's CSP allows data: and blob: images only.
  const img = new Image();
  img.src = url;
  await img.decode();
  const ctx = new OffscreenCanvas(SAMPLE, SAMPLE).getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, SAMPLE, SAMPLE);
  return pickColors(ctx.getImageData(0, 0, SAMPLE, SAMPLE).data);
}

/** Cover colours of the playing track; null when off or unavailable. */
export function useAlbumColors(active: boolean): Colors | null {
  const [colors, setColors] = useState<Colors | null>(null);
  useEffect(() => {
    if (!active) return;
    let alive = true;
    let lastTrack = '';
    let reads = 0;
    let busy = false;
    const poll = async () => {
      if (busy) return;
      busy = true;
      try {
        const status = await getMediaSessions();
        const s = status.kind === 'ready' ? pickActiveSession(status.sessions) : null;
        if (!s) return;
        const track = `${s.appId}|${s.title}|${s.artist}`;
        if (track !== lastTrack) {
          lastTrack = track;
          reads = 0;
        }
        if (reads >= READS_PER_TRACK) return;
        reads += 1;
        const url = await getArtwork(s.appId);
        const next = url ? await extract(url) : null;
        if (alive) setColors(next);
      } catch {
        if (alive) setColors(null); // fall back to the chosen colours
      } finally {
        busy = false;
      }
    };
    void poll();
    const id = window.setInterval(poll, POLL_MS);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [active]);
  return active ? colors : null;
}
