export type WordTimingKind = 'exact' | 'estimated' | 'none';

export interface LyricWord {
  /** Text including any trailing space so it can be rendered verbatim. */
  text: string;
  /** Start time in seconds. */
  start: number;
  /** End time in seconds. */
  end: number;
}

export interface LyricLine {
  time: number;
  end: number;
  text: string;
  words: LyricWord[];
  wordTiming: WordTimingKind;
}

export interface ParsedLyrics {
  lines: LyricLine[];
  /** True when lines carry real timestamps. */
  synced: boolean;
  /** True only when at least one line has genuine word-level timestamps. */
  hasExactWordTiming: boolean;
  metadata: Record<string, string>;
}
