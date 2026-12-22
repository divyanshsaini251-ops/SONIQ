import { describe, expect, it } from 'vitest';
import { parseLrc, clampToDuration } from '../src/services/lyrics/lrc';

describe('parseLrc', () => {
  it('parses standard line timestamps and metadata', () => {
    const r = parseLrc('[ar:Test Artist]\n[ti:Song]\n[00:01.50]Hello world\n[00:05.00]Second line');
    expect(r.synced).toBe(true);
    expect(r.metadata.ar).toBe('Test Artist');
    expect(r.lines).toHaveLength(2);
    expect(r.lines[0].time).toBeCloseTo(1.5);
    expect(r.lines[0].end).toBeCloseTo(5);
    expect(r.hasExactWordTiming).toBe(false);
    expect(r.lines[0].wordTiming).toBe('estimated');
  });

  it('expands multiple timestamps on one line and sorts', () => {
    const r = parseLrc('[00:10.00][00:02.00]Repeat me');
    expect(r.lines.map((l) => l.time)).toEqual([2, 10]);
  });

  it('parses enhanced LRC word timestamps as exact timing', () => {
    const r = parseLrc('[00:10.00]<00:10.00>Hello <00:10.50>big <00:11.25>world\n[00:13.00]next');
    const line = r.lines[0];
    expect(r.hasExactWordTiming).toBe(true);
    expect(line.wordTiming).toBe('exact');
    expect(line.words.map((w) => w.start)).toEqual([10, 10.5, 11.25]);
    expect(line.words[2].end).toBeCloseTo(13);
    expect(line.text).toBe('Hello big world');
  });

  it('applies the [offset:] tag (positive = earlier)', () => {
    const r = parseLrc('[offset:500]\n[00:02.00]Line');
    expect(r.lines[0].time).toBeCloseTo(1.5);
  });

  it('treats text without timestamps as plain lyrics', () => {
    const r = parseLrc('just words\nmore words');
    expect(r.synced).toBe(false);
    expect(r.lines).toHaveLength(2);
    expect(r.lines[0].wordTiming).toBe('none');
  });

  it('keeps empty timed lines as instrumental gaps', () => {
    const r = parseLrc('[00:01.00]A\n[00:05.00]\n[00:09.00]B');
    expect(r.lines[1].words).toHaveLength(0);
    expect(r.lines[1].wordTiming).toBe('none');
  });

  it('ignores malformed lines without throwing', () => {
    expect(() => parseLrc('[99:99.99]ok\n[bad\n<<>>\n\u0000')).not.toThrow();
  });

  it('rejects oversized input', () => {
    expect(() => parseLrc('a'.repeat(1_000_001))).toThrow(/too large/);
  });

  it('clamps the final line to the track duration', () => {
    const r = clampToDuration(parseLrc('[00:58.00]Last line'), 60);
    expect(r.lines[0].end).toBe(60);
  });
});
