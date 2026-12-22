import type { TrackQuery } from '../lyrics/lrclib';

/** Turns a Windows app id (AUMID or exe name) into a name people recognise. */
export function friendlyAppName(appId: string): string {
  const id = appId.toLowerCase();
  const known: [string, string][] = [
    ['soniq.player', 'SONIQ player'],
    ['spotify', 'Spotify'],
    ['brave', 'Brave'],
    ['msedge', 'Microsoft Edge'],
    ['edge', 'Microsoft Edge'],
    ['chrome', 'Google Chrome'],
    ['firefox', 'Firefox'],
    ['opera', 'Opera'],
    ['vlc', 'VLC'],
    ['applemusic', 'Apple Music'],
    ['zune', 'Windows Media Player'],
  ];
  for (const [needle, name] of known) if (id.includes(needle)) return name;
  return appId.replace(/\.exe$/i, '');
}

/** YouTube auto-generated channels append " - Topic" to the artist. */
export function cleanArtist(artist: string): string {
  return artist.replace(/\s*-\s*Topic$/i, '').replace(/VEVO$/i, '').trim();
}

/** Removes noise like "(Official Video)" that hurts lyric matching. */
export function cleanTitle(title: string): string {
  return title
    .replace(/\s*[([][^)\]]*\b(official|lyrics?|video|audio|visuali[sz]er|hd|4k)\b[^)\]]*[)\]]/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export interface TrackInfo {
  title: string;
  artist: string;
  album: string;
  durationSec: number;
}

/** Builds a lyric lookup, or null when the app did not publish enough info. */
export function buildQuery(track: TrackInfo): TrackQuery | null {
  const title = cleanTitle(track.title);
  const artist = cleanArtist(track.artist);
  if (!title || !artist) return null;
  const query: TrackQuery = { title, artist };
  if (track.album.trim()) query.album = track.album.trim();
  if (track.durationSec > 0) query.duration = Math.round(track.durationSec);
  return query;
}
