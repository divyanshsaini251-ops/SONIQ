import { useRef } from 'react';
import { Panel } from '../components/Controls';
import { FullscreenButton } from '../components/FullscreenButton';
import { OpenMusicButton, WebPlayerPanel } from '../components/WebPlayerPanel';
import { LyricsView } from '../components/LyricsView';
import { TimingBadge } from '../components/TimingBadge';
import { useArtwork } from '../hooks/useArtwork';
import { useLivePosition } from '../hooks/useLivePosition';
import type { NowPlaying } from '../hooks/useMediaSessions';
import { usePreviewClock } from '../hooks/usePreviewClock';
import { parseLrc } from '../services/lyrics/lrc';
import { PREVIEW_LRC, PREVIEW_SECONDS } from '../services/lyrics/sample';
import { applyOffset } from '../services/lyrics/sync';
import { friendlyAppName } from '../services/media/normalize';
import { IS_DESKTOP } from '../services/platform';
import { allPresets, loadAmbientPrefs, matchingPresetId } from '../services/visualizer/ambientPrefs';
import { LYRIC_STYLES } from '../stores/defaults';
import { useSettings } from '../stores/settings';

const preview = parseLrc(PREVIEW_LRC);

function ambientPresetName(): string {
  const prefs = loadAmbientPrefs();
  const id = matchingPresetId(prefs);
  return allPresets(prefs).find((p) => p.id === id)?.name ?? 'Custom';
}

function stageMessage(np: NowPlaying): { title: string; body: string } {
  const { session, lyrics } = np;
  if (!session) return { title: '', body: '' };
  const app = friendlyAppName(session.appId);
  if (!session.title) return { title: 'No track information', body: `${app} is playing but did not share a song title with Windows, so SONIQ cannot look up lyrics.` };
  if (!session.artist && lyrics.kind === 'idle') {
    return IS_DESKTOP
      ? { title: 'No artist information', body: `${app} shared a title but no artist. Use Lyrics Studio to search by hand.` }
      : { title: 'Who is the artist?', body: 'Type the artist in the SONIQ player panel so lyrics can be found.' };
  }
  switch (lyrics.kind) {
    case 'loading': return { title: 'Finding lyrics…', body: `${session.title}` };
    case 'none': return { title: 'No lyrics found', body: 'LRCLIB has nothing for this track. You can import an .lrc file in Lyrics Studio.' };
    case 'instrumental': return { title: 'Instrumental', body: 'LRCLIB lists this track as instrumental.' };
    case 'error': return { title: 'Lyrics lookup failed', body: `${lyrics.message} Check your internet connection.` };
    case 'found': return { title: 'Plain lyrics only', body: 'This track has lyrics but no timestamps, so they cannot be synced.' };
    default: return { title: '', body: '' };
  }
}

export function Home({ np }: { np: NowPlaying }) {
  const { lyrics: s } = useSettings();
  const { session, lyrics, snapshot, status } = np;
  const [previewPos] = usePreviewClock(!session, PREVIEW_SECONDS);
  const live = useLivePosition(snapshot, session?.durationSec ?? 0);
  const synced = lyrics.kind === 'found' && lyrics.lyrics.synced ? lyrics.lyrics : null;
  const msg = stageMessage(np);
  const stageRef = useRef<HTMLDivElement>(null);
  const art = useArtwork(session);

  return (
    <>
      <h1>Home</h1>
      <p className="sub">Your music, your atmosphere. Everything stays on this device.</p>
      <div className="grid-2">
        <div className="stage" ref={stageRef}>
          <FullscreenButton target={stageRef} />
          {!session && (
            <>
              <span className="chip badge">Preview text</span>
              <LyricsView lines={preview.lines} position={applyOffset(previewPos, s.offsetMs)} settings={s} />
            </>
          )}
          {session && synced && (
            <>
              <div className="badge"><TimingBadge lyrics={synced} /></div>
              <LyricsView lines={synced.lines} position={applyOffset(live, s.offsetMs)} settings={s} />
            </>
          )}
          {session && !synced && <div className="empty"><b>{msg.title}</b>{msg.body}</div>}
        </div>
        <div className="stack">
          <Panel title="Now playing">
            {session ? (
              <>
                <div className="now-playing">
                  {art && <img className="cover" src={art} alt={`Cover of ${session.album || session.title}`} />}
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 18 }}>{session.title || 'Unknown track'}</div>
                    <div className="muted">{[session.artist, session.album].filter(Boolean).join(' · ') || 'No artist information'}</div>
                  </div>
                </div>
                <div className="row" style={{ marginTop: 10, flexWrap: 'wrap' }}>
                  <span className="chip">{friendlyAppName(session.appId)}</span>
                  <span className="chip">{session.playing ? 'Playing' : 'Paused'}</span>
                  {lyrics.kind === 'found' && <span className="chip ok">Lyrics: {lyrics.source === 'cache' ? 'saved copy' : 'LRCLIB'}</span>}
                </div>
              </>
            ) : (
              <div className="empty" style={{ textAlign: 'left' }}>
                <b>{IS_DESKTOP ? 'No media session detected' : 'Nothing playing yet'}</b>
                {!IS_DESKTOP
                  ? <>Open songs from your device to see synced lyrics.<div style={{ marginTop: 10 }}><OpenMusicButton /></div></>
                  : status?.kind === 'unavailable'
                    ? `Windows media detection failed: ${status.reason}`
                    : 'Play something in Spotify, Brave, Chrome or Edge and it will show up here.'}
              </div>
            )}
          </Panel>
          {!IS_DESKTOP && session && <WebPlayerPanel />}
          <Panel title="Active setup">
            <div className="row spread"><span className="muted">Lyrics style</span><span>{LYRIC_STYLES.find((o) => o.value === s.style)?.label}</span></div>
            <div className="row spread" style={{ marginTop: 8 }}><span className="muted">Ambient preset</span><span>{ambientPresetName()}</span></div>
          </Panel>
        </div>
      </div>
    </>
  );
}
