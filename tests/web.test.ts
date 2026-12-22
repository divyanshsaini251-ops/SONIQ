import { describe, expect, it } from 'vitest';
import { Analyzer, BAR_COUNT, FFT_SIZE, Fft, isSilent, sanitizeAudioConfig, WAVE_POINTS } from '../src/services/audio/webAnalyzer';
import { id3TagLength, isAudioFile, mergeTags, parseId3, tagsFromFileName } from '../src/services/media/trackTags';
import { friendlyAppName } from '../src/services/media/normalize';
import { WEB_PLAYER_ID } from '../src/services/media/webPlayer';
import type { AudioConfig } from '../src/types/audio';

const SR = 48_000;
const sine = (freq: number, amp: number, n = FFT_SIZE) =>
  Float32Array.from({ length: n }, (_, i) => amp * Math.sin((2 * Math.PI * freq * i) / SR));
const still: AudioConfig = { sensitivity: 1, smoothing: 0, fps: 60 };

function settle(a: Analyzer, signal: Float32Array, cfg = still) {
  let f = a.analyze(signal, cfg);
  for (let i = 0; i < 5; i++) f = a.analyze(signal, cfg);
  return f;
}

describe('web FFT (port of fft.rs)', () => {
  it('peaks at the sine bin', () => {
    const n = 256;
    const re = Float32Array.from({ length: n }, (_, i) => Math.sin((2 * Math.PI * 8 * i) / n));
    const im = new Float32Array(n);
    new Fft(n).forward(re, im);
    const mags = Array.from(re, (r, i) => Math.hypot(r, im[i]));
    const peak = mags.slice(0, n / 2).indexOf(Math.max(...mags.slice(0, n / 2)));
    expect(peak).toBe(8);
    expect(Math.abs(mags[8] - n / 2)).toBeLessThan(0.01 * n);
  });

  it('rejects sizes that are not a power of two', () => {
    expect(() => new Fft(100)).toThrow();
  });
});

describe('web analyzer (port of analyzer.rs)', () => {
  it('reports silence as all zero', () => {
    const f = settle(new Analyzer(SR), new Float32Array(FFT_SIZE));
    expect(isSilent(f)).toBe(true);
    expect(f.beat).toBe(0);
    expect(f.bars).toHaveLength(BAR_COUNT);
    expect(f.waveform).toHaveLength(WAVE_POINTS);
  });

  it('lights the matching bar for a 1 kHz tone', () => {
    const a = new Analyzer(SR);
    const f = settle(a, sine(1000, 0.5));
    const peak = f.bars.indexOf(Math.max(...f.bars));
    expect(a.centers[peak]).toBeGreaterThan(800);
    expect(a.centers[peak]).toBeLessThan(1250);
    expect(f.mid).toBeGreaterThan(f.bass);
    expect(f.mid).toBeGreaterThan(f.treble);
  });

  it('turns a sudden bass hit into a beat that fades on steady sound', () => {
    const a = new Analyzer(SR);
    settle(a, new Float32Array(FFT_SIZE));
    const bass = sine(60, 0.8);
    const hit = a.analyze(bass, still);
    expect(hit.bass).toBeGreaterThan(hit.treble);
    expect(hit.beat).toBeGreaterThan(0.3);
    let last = hit.beat;
    for (let i = 0; i < 80; i++) last = a.analyze(bass, still).beat;
    expect(last).toBeLessThan(0.1);
  });

  it('zero-pads short input without throwing', () => {
    const a = new Analyzer(SR);
    expect(a.analyze([0.5, -0.5, 0.25], still).bars).toHaveLength(BAR_COUNT);
    expect(() => a.analyze([], still)).not.toThrow();
  });

  it('keeps bar edges ordered and in range', () => {
    for (const rate of [44_100, 48_000, 96_000]) {
      let prev = 0;
      for (const [lo, hi] of new Analyzer(rate).edges) {
        expect(lo).toBeGreaterThanOrEqual(prev);
        expect(hi).toBeGreaterThanOrEqual(lo);
        expect(hi).toBeLessThan(FFT_SIZE / 2);
        prev = lo;
      }
    }
  });

  it('clamps config and replaces NaN', () => {
    expect(sanitizeAudioConfig({ sensitivity: 99, smoothing: NaN, fps: 1 })).toEqual({ sensitivity: 4, smoothing: 0.6, fps: 15 });
  });
});

describe('track tags', () => {
  it('reads artist and title from common file names', () => {
    expect(tagsFromFileName('01 - Adele - Hello.mp3')).toEqual({ artist: 'Adele', title: 'Hello', album: '' });
    expect(tagsFromFileName('Daft_Punk_-_One_More_Time.flac')).toEqual({ artist: 'Daft Punk', title: 'One More Time', album: '' });
    expect(tagsFromFileName('just a title.m4a')).toEqual({ artist: '', title: 'just a title', album: '' });
  });

  it('recognises audio files', () => {
    expect(isAudioFile('song.MP3')).toBe(true);
    expect(isAudioFile('blob', 'audio/ogg')).toBe(true);
    expect(isAudioFile('notes.txt', 'text/plain')).toBe(false);
  });

  const frame = (id: string, text: string, enc = 3) => {
    const body = enc === 3 ? new TextEncoder().encode(text) : Uint8Array.from(text, (c) => c.charCodeAt(0));
    const size = body.length + 1;
    return [...id].map((c) => c.charCodeAt(0)).concat([0, 0, (size >> 7) & 0x7f, size & 0x7f, 0, 0, enc, ...body]);
  };
  const tag = (version: number, frames: number[]) => {
    const size = frames.length + 16; // trailing padding
    return Uint8Array.from([0x49, 0x44, 0x33, version, 0, 0, 0, 0, (size >> 7) & 0x7f, size & 0x7f, ...frames, ...new Array(16).fill(0)]);
  };

  it('parses ID3v2.4 UTF-8 and v2.3 Latin-1 text frames', () => {
    const v4 = tag(4, [...frame('TIT2', 'Héllo'), ...frame('TPE1', 'Adele'), ...frame('TALB', '25')]);
    expect(parseId3(v4)).toEqual({ title: 'Héllo', artist: 'Adele', album: '25' });
    const v3 = tag(3, [...frame('TPE1', 'Queen', 0), ...frame('COMM', 'skip me', 0), ...frame('TIT2', 'Bohemian Rhapsody', 0)]);
    expect(parseId3(v3)).toEqual({ artist: 'Queen', title: 'Bohemian Rhapsody' });
  });

  const apic = (type: number, bytes: number[], enc = 0) => {
    const desc = enc === 1 ? [0xff, 0xfe, 0x41, 0x00, 0, 0] : [0x41, 0]; // "A"
    const body = [enc, ...[...'image/png'].map((c) => c.charCodeAt(0)), 0, type, ...desc, ...bytes];
    const size = body.length;
    return [...'APIC'].map((c) => c.charCodeAt(0)).concat([0, 0, (size >> 7) & 0x7f, size & 0x7f, 0, 0, ...body]);
  };

  it('reads the embedded cover and prefers the front cover', () => {
    const t = tag(4, [...frame('TIT2', 'Song'), ...apic(0, [1, 2, 3]), ...apic(3, [9, 8, 7, 6], 1)]);
    expect(id3TagLength(t)).toBe(t.length);
    const r = parseId3(t);
    expect(r?.title).toBe('Song');
    expect(r?.picture?.mime).toBe('image/png');
    expect([...r!.picture!.data]).toEqual([9, 8, 7, 6]);
    expect(parseId3(tag(3, frame('TIT2', 'No art', 0)))?.picture).toBeUndefined();
  });

  it('returns null without a tag and falls back to the file name', () => {
    expect(parseId3(new Uint8Array(64))).toBeNull();
    expect(mergeTags(null, 'Queen - Bohemian Rhapsody.mp3')).toEqual({ artist: 'Queen', title: 'Bohemian Rhapsody', album: '' });
    expect(mergeTags({ title: 'Real Title' }, 'Queen - Wrong.mp3')).toEqual({ artist: 'Queen', title: 'Real Title', album: '' });
  });

  it('names the web player nicely', () => {
    expect(friendlyAppName(WEB_PLAYER_ID)).toBe('SONIQ player');
  });
});
