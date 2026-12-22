/** Track details read from a local audio file. Pure functions, unit-tested. */

export interface TrackTags {
  title: string;
  artist: string;
  album: string;
}

const AUDIO_EXT = /\.(mp3|m4a|aac|flac|wav|ogg|oga|opus|webm|weba)$/i;

export function isAudioFile(name: string, type = ''): boolean {
  return type.startsWith('audio/') || AUDIO_EXT.test(name);
}

/** "01 - Artist - Title.mp3" → { artist, title }. Without a dash, it is all title. */
export function tagsFromFileName(fileName: string): TrackTags {
  const base = fileName
    .replace(/\.[^.]+$/, '')
    .replace(/_/g, ' ')
    .replace(/^\s*\d{1,3}\s*[-.)]\s*/, '')
    .trim();
  const parts = base.split(/\s+[-–—]\s+/);
  if (parts.length >= 2) return { artist: parts[0].trim(), title: parts.slice(1).join(' - ').trim(), album: '' };
  return { artist: '', title: base, album: '' };
}

function decodeText(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';
  const enc = bytes[0];
  const body = bytes.subarray(1);
  let text: string;
  if (enc === 1 || enc === 2) {
    // UTF-16: with a BOM (1) or big-endian without one (2).
    let le = false;
    let data = body;
    if (enc === 1 && body.length >= 2) {
      le = body[0] === 0xff && body[1] === 0xfe;
      data = body.subarray(2);
    }
    text = new TextDecoder(le ? 'utf-16le' : 'utf-16be').decode(data);
  } else {
    text = new TextDecoder(enc === 3 ? 'utf-8' : 'latin1').decode(body);
  }
  // Multiple values are NUL-separated; keep the first.
  return text.split('\0')[0].trim();
}

export interface Id3Picture {
  mime: string;
  data: Uint8Array;
}

export interface Id3Result extends Partial<TrackTags> {
  picture?: Id3Picture;
}

/** Index just past a NUL terminator (two bytes wide for UTF-16). */
function skipTerminated(b: Uint8Array, from: number, wide: boolean): number {
  const step = wide ? 2 : 1;
  for (let i = from; i + step <= b.length; i += step) {
    if (b[i] === 0 && (!wide || b[i + 1] === 0)) return i + step;
  }
  return b.length;
}

/** APIC (v2.3/2.4) or PIC (v2.2) body → image. Returns the picture type too. */
function readPicture(body: Uint8Array, v22: boolean): (Id3Picture & { type: number }) | null {
  if (body.length < 4) return null;
  const wide = body[0] === 1 || body[0] === 2;
  let pos = 1;
  let mime: string;
  if (v22) {
    const fmt = String.fromCharCode(...body.subarray(1, 4)).toLowerCase();
    mime = fmt === 'png' ? 'image/png' : 'image/jpeg';
    pos = 4;
  } else {
    const end = skipTerminated(body, pos, false);
    mime = new TextDecoder('latin1').decode(body.subarray(pos, end - 1)).toLowerCase() || 'image/jpeg';
    if (!mime.includes('/')) mime = `image/${mime === 'jpg' ? 'jpeg' : mime}`;
    pos = end;
  }
  const type = body[pos];
  pos = skipTerminated(body, pos + 1, wide);
  const data = body.subarray(pos);
  return data.length > 0 ? { mime, data, type } : null;
}

const synchsafe = (b: Uint8Array, i: number) =>
  ((b[i] & 0x7f) << 21) | ((b[i + 1] & 0x7f) << 14) | ((b[i + 2] & 0x7f) << 7) | (b[i + 3] & 0x7f);

/** Total ID3v2 tag length (header included) from the first 10 bytes, or 0 when there is no tag. */
export function id3TagLength(head: Uint8Array): number {
  if (head.length < 10 || head[0] !== 0x49 || head[1] !== 0x44 || head[2] !== 0x33) return 0;
  return 10 + synchsafe(head, 6);
}

/**
 * Reads title/artist/album and the cover picture from an ID3v2.2–2.4 tag at
 * the start of `bytes`. Returns null when there is no tag. Unknown or broken
 * frames are skipped.
 */
export function parseId3(bytes: Uint8Array): Id3Result | null {
  if (bytes.length < 10 || bytes[0] !== 0x49 || bytes[1] !== 0x44 || bytes[2] !== 0x33) return null;
  const version = bytes[3];
  const flags = bytes[5];
  const end = Math.min(bytes.length, 10 + synchsafe(bytes, 6));
  let pos = 10;
  if (flags & 0x40 && version >= 3) {
    // Extended header: v2.4 size includes itself, v2.3 does not.
    const size = version === 4 ? synchsafe(bytes, pos) : new DataView(bytes.buffer, bytes.byteOffset + pos, 4).getUint32(0) + 4;
    pos += size;
  }

  const ids: Record<string, keyof TrackTags> =
    version === 2 ? { TT2: 'title', TP1: 'artist', TAL: 'album' } : { TIT2: 'title', TPE1: 'artist', TALB: 'album' };
  const idLen = version === 2 ? 3 : 4;
  const headerLen = version === 2 ? 6 : 10;
  const out: Id3Result = {};
  const picId = version === 2 ? 'PIC' : 'APIC';
  let pictureType = -1;

  while (pos + headerLen <= end) {
    const id = String.fromCharCode(...bytes.subarray(pos, pos + idLen));
    if (!/^[A-Z0-9]+$/.test(id)) break; // padding
    let size: number;
    if (version === 2) size = (bytes[pos + 3] << 16) | (bytes[pos + 4] << 8) | bytes[pos + 5];
    else if (version === 4) size = synchsafe(bytes, pos + 4);
    else size = new DataView(bytes.buffer, bytes.byteOffset + pos + 4, 4).getUint32(0);
    const start = pos + headerLen;
    if (size <= 0 || start + size > end) break;
    const key = ids[id];
    if (key) {
      const value = decodeText(bytes.subarray(start, start + size));
      if (value) out[key] = value;
    } else if (id === picId && pictureType !== 3) {
      // Prefer the front cover (type 3); otherwise keep the first picture.
      const pic = readPicture(bytes.subarray(start, start + size), version === 2);
      if (pic && (pictureType === -1 || pic.type === 3)) {
        out.picture = { mime: pic.mime, data: pic.data };
        pictureType = pic.type;
      }
    }
    pos = start + size;
  }
  return out;
}

/** Tags first, file name as the fallback for anything missing. */
export function mergeTags(fromFile: Partial<TrackTags> | null, fileName: string): TrackTags {
  const guess = tagsFromFileName(fileName);
  return {
    title: fromFile?.title || guess.title,
    artist: fromFile?.artist || guess.artist,
    album: fromFile?.album || '',
  };
}
