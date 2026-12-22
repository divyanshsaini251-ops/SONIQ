import { describe, expect, it } from 'vitest';
import { pickActiveSession, type MediaSession } from '../src/services/media/mediaService';
import { buildQuery, cleanArtist, cleanTitle, friendlyAppName } from '../src/services/media/normalize';
import { formatTime } from '../src/utils/format';

const base: MediaSession = {
  appId: 'a', title: 't', artist: 'x', album: '', durationSec: 100, positionSec: 0,
  playing: false, canPlay: true, canPause: true, canNext: true, canPrevious: true, canSeek: true,
};

describe('media session selection', () => {
  it('returns null for no sessions', () => {
    expect(pickActiveSession([])).toBeNull();
  });
  it('prefers the user-selected session', () => {
    const s = [{ ...base, appId: 'a', playing: true }, { ...base, appId: 'b' }];
    expect(pickActiveSession(s, 'b')?.appId).toBe('b');
  });
  it('falls back to a playing session, then the first', () => {
    const s = [{ ...base, appId: 'a' }, { ...base, appId: 'b', playing: true }];
    expect(pickActiveSession(s)?.appId).toBe('b');
    expect(pickActiveSession([{ ...base, appId: 'a' }, { ...base, appId: 'b' }])?.appId).toBe('a');
  });
  it('ignores a selected app that has disappeared', () => {
    expect(pickActiveSession([{ ...base, appId: 'a', playing: true }], 'gone')?.appId).toBe('a');
  });
});

describe('track normalisation', () => {
  it('names common apps', () => {
    expect(friendlyAppName('Spotify.exe')).toBe('Spotify');
    expect(friendlyAppName('Brave')).toBe('Brave');
    expect(friendlyAppName('MSEdge')).toBe('Microsoft Edge');
    expect(friendlyAppName('Chrome')).toBe('Google Chrome');
    expect(friendlyAppName('Custom.exe')).toBe('Custom');
  });
  it('cleans artist and title noise', () => {
    expect(cleanArtist('Some Artist - Topic')).toBe('Some Artist');
    expect(cleanTitle('My Song (Official Video)')).toBe('My Song');
    expect(cleanTitle('My Song [Lyrics]')).toBe('My Song');
    expect(cleanTitle('My Song (Live at Home)')).toBe('My Song (Live at Home)');
  });
  it('builds a lyric query only when title and artist exist', () => {
    expect(buildQuery({ title: '', artist: 'A', album: '', durationSec: 0 })).toBeNull();
    expect(buildQuery({ title: 'T', artist: '', album: '', durationSec: 0 })).toBeNull();
    expect(buildQuery({ title: 'T (Official Audio)', artist: 'A - Topic', album: 'Al', durationSec: 200.4 }))
      .toEqual({ title: 'T', artist: 'A', album: 'Al', duration: 200 });
  });
});

describe('formatTime', () => {
  it('formats minutes, hours and bad input', () => {
    expect(formatTime(65)).toBe('1:05');
    expect(formatTime(3725)).toBe('1:02:05');
    expect(formatTime(NaN)).toBe('0:00');
  });
});
