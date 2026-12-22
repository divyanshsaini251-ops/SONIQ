import { Panel } from '../components/Controls';
import { WebPlayerPanel } from '../components/WebPlayerPanel';
import type { NowPlaying } from '../hooks/useMediaSessions';
import { friendlyAppName } from '../services/media/normalize';
import { DOWNLOAD_URL, IS_DESKTOP } from '../services/platform';

export function AudioSources({ np }: { np: NowPlaying }) {
  const { status, session, selectedAppId, select } = np;
  if (!IS_DESKTOP) {
    return (
      <>
        <h1>Audio Sources</h1>
        <p className="sub">
          Browsers cannot see what other apps are playing, so the web version plays your songs itself. For Spotify, YouTube and other apps,
          use the visualizer's tab or screen audio option, or get the <a href={DOWNLOAD_URL} target="_blank" rel="noreferrer">Windows app</a>, which detects them automatically.
        </p>
        <WebPlayerPanel />
      </>
    );
  }
  return (
    <>
      <h1>Audio Sources</h1>
      <p className="sub">SONIQ lists the media sessions Windows reports. Apps or sites that publish no session information cannot be detected.</p>
      <Panel title="Detected sessions">
        {status === null && <span className="muted">Checking…</span>}
        {status?.kind === 'unavailable' && (
          <div className="empty" style={{ textAlign: 'left' }}>
            <b>Windows media detection failed</b>
            {status.reason}
          </div>
        )}
        {status?.kind === 'ready' && status.sessions.length === 0 && (
          <span className="muted">No active media sessions. Start playback in Spotify, Brave, Chrome, Edge or another player.</span>
        )}
        {status?.kind === 'ready' && status.sessions.length > 0 && (
          <div role="radiogroup" aria-label="Media source">
            <label className="source-row">
              <input type="radio" name="source" checked={selectedAppId === null} onChange={() => select(null)} />
              <span>Automatic</span>
              <span className="muted">Follows whatever is playing</span>
            </label>
            {status.sessions.map((s) => (
              <label key={s.appId} className="source-row">
                <input type="radio" name="source" checked={selectedAppId === s.appId} onChange={() => select(s.appId)} />
                <span>{friendlyAppName(s.appId)}</span>
                <span className="muted ellipsis">
                  {s.title ? `${s.artist ? `${s.artist} – ` : ''}${s.title}` : 'No track information published'}
                  {' · '}{s.playing ? 'Playing' : 'Paused'}
                  {session?.appId === s.appId ? ' · In use' : ''}
                </span>
              </label>
            ))}
          </div>
        )}
      </Panel>
    </>
  );
}
