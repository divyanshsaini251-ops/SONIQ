import type { LyricLine, LyricWord } from '../../types/lyrics';

export interface PlaybackSnapshot {
  /** Position in seconds when the snapshot was taken. */
  position: number;
  /** Wall-clock time in ms (performance.now style) of the snapshot. */
  timestamp: number;
  playing: boolean;
  rate: number;
}

/** Interpolates the playback position between media-session updates. */
export function interpolatePosition(snap: PlaybackSnapshot, now: number, duration?: number): number {
  if (!snap.playing) return snap.position;
  const elapsed = Math.max(0, (now - snap.timestamp) / 1000) * (snap.rate || 1);
  const pos = snap.position + elapsed;
  return duration && duration > 0 ? Math.min(pos, duration) : pos;
}

/**
 * Index of the last line whose start time is <= position, or -1 before the
 * first line. Binary search keeps seeks cheap.
 */
export function findActiveLineIndex(lines: readonly LyricLine[], position: number): number {
  let lo = 0;
  let hi = lines.length - 1;
  let result = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].time <= position) {
      result = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return result;
}

/** Progress of a word at the given position, clamped to 0..1. */
export function wordProgress(word: LyricWord, position: number): number {
  if (position <= word.start) return 0;
  if (position >= word.end || word.end <= word.start) return 1;
  return (position - word.start) / (word.end - word.start);
}

/** A positive offset makes lyrics appear earlier; a negative offset delays them. */
export function applyOffset(positionSec: number, offsetMs: number): number {
  return positionSec + offsetMs / 1000;
}
