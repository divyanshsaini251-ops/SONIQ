import type { LyricWord } from '../../types/lyrics';

/** Upper bound on how long a line is assumed to be sung, per word. */
const SECONDS_PER_WORD_CAP = 0.7;
const BASE_SECONDS = 0.5;

/**
 * Estimates word timings for a line that only has a line-level timestamp.
 * This is an approximation based on character count and must be presented to
 * the user as "estimated", never as true word-level timing.
 */
export function estimateWordTimings(text: string, start: number, end: number): LyricWord[] {
  const tokens = text.match(/\S+\s*/g) ?? [];
  if (tokens.length === 0) return [];

  const available = Math.max(0, end - start);
  const spoken = Math.min(available, tokens.length * SECONDS_PER_WORD_CAP + BASE_SECONDS);
  const weights = tokens.map((t) => t.trim().length + 1);
  const total = weights.reduce((a, b) => a + b, 0);

  let cursor = start;
  return tokens.map((token, i) => {
    const wordStart = cursor;
    cursor += (weights[i] / total) * spoken;
    return { text: token, start: wordStart, end: cursor };
  });
}
