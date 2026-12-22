import type { LyricLine, LyricWord, ParsedLyrics } from '../../types/lyrics';
import { estimateWordTimings } from './timing';

const LINE_TAG = /^\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/;
const META_TAG = /^\[([A-Za-z#]+):(.*)\]\s*$/;
const WORD_TAG = /<(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?>/g;

/** Hard limit protecting the parser from absurdly large imported files. */
export const MAX_LRC_CHARS = 1_000_000;
const DEFAULT_LAST_LINE_SECONDS = 4;

function toSeconds(min: string, sec: string, frac?: string): number {
  const fraction = frac ? Number(`0.${frac}`) : 0;
  return Number(min) * 60 + Number(sec) + fraction;
}

interface RawWord {
  text: string;
  start: number;
}

/** Splits `<mm:ss.xx>` tagged text into words. Returns null if no tags exist. */
function parseWordTags(text: string, lineTime: number, offset: number): RawWord[] | null {
  const matches = [...text.matchAll(WORD_TAG)];
  if (matches.length === 0) return null;

  const words: RawWord[] = [];
  const leading = text.slice(0, matches[0].index);
  if (leading.trim()) words.push({ text: leading, start: lineTime });

  matches.forEach((m, i) => {
    const from = (m.index ?? 0) + m[0].length;
    const to = i + 1 < matches.length ? matches[i + 1].index : text.length;
    const segment = text.slice(from, to);
    const start = toSeconds(m[1], m[2], m[3]) - offset;
    if (segment.trim() === '') {
      if (words.length > 0 && segment.length > 0) words[words.length - 1].text += ' ';
      return;
    }
    words.push({ text: segment, start });
  });
  return words;
}

export function parseLrc(input: string): ParsedLyrics {
  if (input.length > MAX_LRC_CHARS) {
    throw new Error('Lyrics file is too large to import.');
  }

  const metadata: Record<string, string> = {};
  const entries: { time: number; text: string; raw: RawWord[] | null }[] = [];
  const plain: string[] = [];
  let offset = 0;

  for (const rawLine of input.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    const times: number[] = [];
    let rest = line;
    let m: RegExpExecArray | null;
    while ((m = LINE_TAG.exec(rest))) {
      times.push(toSeconds(m[1], m[2], m[3]));
      rest = rest.slice(m[0].length);
    }

    if (times.length === 0) {
      const meta = META_TAG.exec(line);
      if (meta) {
        const key = meta[1].toLowerCase();
        metadata[key] = meta[2].trim();
        if (key === 'offset') {
          const ms = Number(meta[2].trim());
          if (Number.isFinite(ms)) offset = ms / 1000;
        }
      } else {
        plain.push(line);
      }
      continue;
    }

    const body = rest.replace(/^\s+/, '');
    for (const t of times) {
      const lineTime = t - offset;
      const raw = parseWordTags(body, lineTime, offset);
      const text = body.replace(WORD_TAG, '').replace(/\s+/g, ' ').trim();
      entries.push({ time: lineTime, text, raw });
    }
  }

  if (entries.length === 0) {
    const lines: LyricLine[] = plain.map((text) => ({
      time: 0,
      end: 0,
      text,
      words: (text.match(/\S+\s*/g) ?? []).map((w) => ({ text: w, start: 0, end: 0 })),
      wordTiming: 'none',
    }));
    return { lines, synced: false, hasExactWordTiming: false, metadata };
  }

  entries.sort((a, b) => a.time - b.time);

  let hasExact = false;
  const lines: LyricLine[] = entries.map((entry, i) => {
    const next = entries[i + 1];
    const end = next ? next.time : entry.time + DEFAULT_LAST_LINE_SECONDS;

    if (entry.raw && entry.raw.length > 0) {
      hasExact = true;
      const raw = entry.raw;
      const words: LyricWord[] = raw.map((w, wi) => ({
        text: w.text,
        start: w.start,
        end: wi + 1 < raw.length ? raw[wi + 1].start : end,
      }));
      return { time: entry.time, end, text: entry.text, words, wordTiming: 'exact' };
    }

    const words = estimateWordTimings(entry.text, entry.time, end);
    return {
      time: entry.time,
      end,
      text: entry.text,
      words,
      wordTiming: words.length > 0 ? 'estimated' : 'none',
    };
  });

  return { lines, synced: true, hasExactWordTiming: hasExact, metadata };
}

/** Stops the final line from running past the end of the song. */
export function clampToDuration(lyrics: ParsedLyrics, durationSec: number): ParsedLyrics {
  if (!lyrics.synced || !(durationSec > 0)) return lyrics;
  const lines = lyrics.lines.map((l) => {
    if (l.end <= durationSec) return l;
    const end = Math.max(l.time, durationSec);
    return { ...l, end, words: l.words.map((w) => ({ ...w, end: Math.min(w.end, end) })) };
  });
  return { ...lyrics, lines };
}
