import { Music2, Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { useArtwork } from '../hooks/useArtwork';
import { useLivePosition } from '../hooks/useLivePosition';
import type { NowPlaying } from '../hooks/useMediaSessions';
import { controlMedia, type MediaAction } from '../services/media/mediaService';
import { useAudioStatus } from '../services/audio/audioStore';
import { friendlyAppName } from '../services/media/normalize';
import { IS_DESKTOP } from '../services/platform';
import { formatTime } from '../utils/format';
import { OpenMusicButton } from './WebPlayerPanel';

export function MiniPlayer({ np }: { np: NowPlaying }) {
  const { session, status, snapshot } = np;
  const audio = useAudioStatus();
  const art = useArtwork(session);
  const duration = session?.durationSec ?? 0;
  const pos = useLivePosition(snapshot, duration);
  const pct = duration > 0 ? Math.min(100, (pos / duration) * 100) : 0;
  const run = (action: MediaAction, seconds?: number) => {
    if (session) void controlMedia(session.appId, action, seconds);
  };

  return (
    <footer className="mini" aria-label="Now playing">
      <div className="art">{art ? <img src={art} alt="" /> : <Music2 size={20} />}</div>
      <div style={{ minWidth: 200, maxWidth: 260 }}>
        {session ? (
          <>
            <div className="ellipsis">{session.title || 'Unknown track'}</div>
            <div className="muted ellipsis">{session.artist || friendlyAppName(session.appId)}</div>
          </>
        ) : (
          <>
            <div>Nothing playing</div>
            <div className="muted">{!IS_DESKTOP ? 'Open songs to begin' : status?.kind === 'unavailable' ? 'Media detection failed' : 'Start music in any app'}</div>
          </>
        )}
      </div>
      <div className="row" style={{ gap: 4 }}>
        <button className="icon-btn" aria-label="Previous track" disabled={!session?.canPrevious} onClick={() => run('previous')}><SkipBack size={16} /></button>
        <button
          className="icon-btn"
          aria-label={session?.playing ? 'Pause' : 'Play'}
          disabled={!session || (session.playing ? !session.canPause : !session.canPlay)}
          onClick={() => run('playPause')}
        >
          {session?.playing ? <Pause size={16} /> : <Play size={16} />}
        </button>
        <button className="icon-btn" aria-label="Next track" disabled={!session?.canNext} onClick={() => run('next')}><SkipForward size={16} /></button>
      </div>
      <span className="muted time">{formatTime(pos)}</span>
      <div
        className={`bar${session?.canSeek ? ' seekable' : ''}`}
        role="progressbar"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
        onClick={(e) => {
          if (!session?.canSeek || duration <= 0) return;
          const rect = e.currentTarget.getBoundingClientRect();
          run('seek', ((e.clientX - rect.left) / rect.width) * duration);
        }}
      >
        <div style={{ width: `${pct}%`, height: '100%', background: 'var(--violet)', borderRadius: 2 }} />
      </div>
      <span className="muted time">{formatTime(duration)}</span>
      {!IS_DESKTOP && <OpenMusicButton label="Open" ghost />}
      {audio.capturing && <span className="chip ok" title={`Analysing audio from ${audio.device ?? 'your output device'}`}>● Audio capture on</span>}
    </footer>
  );
}
