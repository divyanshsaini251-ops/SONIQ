import { useRef, useSyncExternalStore } from 'react';
import { FolderOpen } from 'lucide-react';
import { Panel } from './Controls';
import { loadAudioPrefs } from '../services/audio/audioPrefs';
import { startAudio } from '../services/audio/audioStore';
import { getWebStatus, PLAYER_SOURCE } from '../services/audio/webAudio';
import {
  editCurrentTrack, getPlayerError, getQueue, getQueueIndex, loadFiles, subscribePlayer,
} from '../services/media/webPlayer';

/** Loads songs and, unless another source is chosen, starts analysing them for the visuals. */
export async function openMusic(files: Iterable<File>): Promise<void> {
  if ((await loadFiles(files)) === 0) return;
  const source = loadAudioPrefs().deviceName;
  const status = await getWebStatus();
  if (!status.capturing && (source === null || source === PLAYER_SOURCE)) await startAudio(null);
}

/** Re-renders when the web player's queue, track or error changes. */
function usePlayerState() {
  const queue = useSyncExternalStore(subscribePlayer, getQueue);
  const index = useSyncExternalStore(subscribePlayer, getQueueIndex);
  const error = useSyncExternalStore(subscribePlayer, getPlayerError);
  return { queue, index, error, current: queue[index] ?? null };
}

export function OpenMusicButton({ label = 'Open music files', ghost = false }: { label?: string; ghost?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button className={ghost ? 'btn ghost' : 'btn'} onClick={() => ref.current?.click()}><FolderOpen size={14} /> {label}</button>
      <input
        ref={ref}
        type="file"
        accept="audio/*,.mp3,.m4a,.flac,.wav,.ogg,.opus"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files) void openMusic([...e.target.files]);
          e.target.value = '';
        }}
      />
    </>
  );
}

/** Web build only: the built-in player that stands in for Windows media detection. */
export function WebPlayerPanel() {
  const { queue, index, error, current } = usePlayerState();
  return (
    <Panel title="SONIQ player">
      <div className="row" style={{ flexWrap: 'wrap', marginBottom: 10 }}>
        <OpenMusicButton label={current ? 'Open other files' : 'Open music files'} />
        <span className="muted" style={{ fontSize: 12 }}>or drop songs anywhere on this page</span>
      </div>
      {error && <p className="muted" role="alert" style={{ marginTop: 0 }}>{error}</p>}
      {current ? (
        <>
          <p className="muted" style={{ margin: '0 0 10px', fontSize: 12, lineHeight: 1.5 }}>
            Lyrics are looked up by title and artist. If they are wrong, fix them here.
          </p>
          <label className="field plain"><span>Title</span>
            <input type="text" defaultValue={current.title} key={`t${index}`} onBlur={(e) => editCurrentTrack({ title: e.target.value.trim() })} />
          </label>
          <label className="field plain"><span>Artist</span>
            <input type="text" defaultValue={current.artist} key={`a${index}`} onBlur={(e) => editCurrentTrack({ artist: e.target.value.trim() })} />
          </label>
          {queue.length > 1 && (
            <ol className="muted queue">
              {queue.map((t, i) => (
                <li key={i} aria-current={i === index ? 'true' : undefined}>{t.artist ? `${t.artist} – ${t.title}` : t.title}</li>
              ))}
            </ol>
          )}
        </>
      ) : (
        <p className="muted" style={{ margin: 0, fontSize: 13, lineHeight: 1.6 }}>
          Songs play right here in your browser and never leave your device. SONIQ finds synced lyrics and drives the visualizer and lighting from them.
        </p>
      )}
    </Panel>
  );
}
