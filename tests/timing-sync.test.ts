import { describe, expect, it } from 'vitest';
import { estimateWordTimings } from '../src/services/lyrics/timing';
import {
  applyOffset, findActiveLineIndex, interpolatePosition, wordProgress,
} from '../src/services/lyrics/sync';
import { parseLrc } from '../src/services/lyrics/lrc';

describe('estimateWordTimings', () => {
  it('distributes words contiguously within the line', () => {
    const w = estimateWordTimings('one two three', 10, 20);
    expect(w[0].start).toBe(10);
    for (let i = 1; i < w.length; i++) expect(w[i].start).toBeCloseTo(w[i - 1].end);
    expect(w[w.length - 1].end).toBeLessThanOrEqual(20);
  });
  it('caps the sung duration for very long gaps', () => {
    const w = estimateWordTimings('hi there', 0, 60);
    expect(w[w.length - 1].end).toBeLessThan(5);
  });
  it('returns nothing for empty text', () => {
    expect(estimateWordTimings('   ', 0, 5)).toEqual([]);
  });
});

describe('sync engine', () => {
  const lines = parseLrc('[00:05.00]a\n[00:10.00]b\n[00:15.00]c').lines;

  it('finds the active line, including before the first line and after seeks', () => {
    expect(findActiveLineIndex(lines, 1)).toBe(-1);
    expect(findActiveLineIndex(lines, 5)).toBe(0);
    expect(findActiveLineIndex(lines, 12)).toBe(1);
    expect(findActiveLineIndex(lines, 999)).toBe(2);
    expect(findActiveLineIndex(lines, 6)).toBe(0); // seek backwards
  });

  it('computes word progress clamped to 0..1', () => {
    const w = { text: 'x', start: 2, end: 4 };
    expect(wordProgress(w, 1)).toBe(0);
    expect(wordProgress(w, 3)).toBeCloseTo(0.5);
    expect(wordProgress(w, 9)).toBe(1);
  });

  it('applies positive and negative offsets', () => {
    expect(applyOffset(10, 500)).toBeCloseTo(10.5);
    expect(applyOffset(10, -500)).toBeCloseTo(9.5);
  });

  it('interpolates while playing and freezes while paused', () => {
    const snap = { position: 30, timestamp: 1000, playing: true, rate: 1 };
    expect(interpolatePosition(snap, 3000)).toBeCloseTo(32);
    expect(interpolatePosition({ ...snap, playing: false }, 3000)).toBe(30);
    expect(interpolatePosition(snap, 100000, 40)).toBe(40);
  });
});
