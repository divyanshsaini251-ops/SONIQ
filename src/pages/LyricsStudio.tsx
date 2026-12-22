import { useMemo, useRef, useState } from 'react';
import { Pause, Play, Search, Upload } from 'lucide-react';
import { LyricsView } from '../components/LyricsView';
import { ColorField, Panel, Segmented, Slider } from '../components/Controls';
import { DesktopAppPanel } from '../components/DesktopAppPanel';
import { OverlayPanel } from '../components/OverlayPanel';
import { usePreviewClock } from '../hooks/usePreviewClock';
import { fetchLyrics } from '../services/lyrics/lrclib';
import { parseLrc } from '../services/lyrics/lrc';
import { applyOffset } from '../services/lyrics/sync';
import { PREVIEW_LRC, PREVIEW_SECONDS } from '../services/lyrics/sample';
import { IS_DESKTOP } from '../services/platform';
import { FONT_FAMILIES } from '../stores/defaults';
import { settingsStore, useSettings } from '../stores/settings';
import { LocalStorageStore } from '../utils/storage';
import type { LyricStyleId } from '../types/settings';
import type { ParsedLyrics } from '../types/lyrics';

const STYLE_OPTIONS: { value: LyricStyleId; label: string }[] = [
  { value: 'karaoke', label: 'Karaoke Highlight' },
  { value: 'floating', label: 'Floating Words' },
  { value: 'fade', label: 'Fade Transition' },
  { value: 'typewriter', label: 'Typewriter' },
  { value: 'minimal', label: 'Minimal' },
];
const cache = new LocalStorageStore();

function timingBadge(l: ParsedLyrics) {
  if (!l.synced) return <span className="chip warn">Plain lyrics: no timing</span>;
  return l.hasExactWordTiming
    ? <span className="chip ok">Word timing: exact</span>
    : <span className="chip warn">Word timing: estimated from line times</span>;
}

export function LyricsStudio() {
  const { lyrics: s } = useSettings();
  const [playing, setPlaying] = useState(true);
  const [pos, setPos] = useClockPos(playing);
  const [lyrics, setLyrics] = useState<ParsedLyrics>(() => parseLrc(PREVIEW_LRC));
  const [sourceLabel, setSourceLabel] = useState('Built-in preview text');
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const set = settingsStore.updateLyrics;
  const effective = applyOffset(pos, s.offsetMs);
  const duration = useMemo(() => lyrics.lines.reduce((m, l) => Math.max(m, l.end), PREVIEW_SECONDS), [lyrics]);

  async function search() {
    if (!title.trim() || !artist.trim()) return setMessage('Enter both a title and an artist.');
    setMessage('Searching LRCLIB…');
    try {
      const res = await fetchLyrics({ title, artist }, cache);
      if (res.instrumental) return setMessage('LRCLIB lists this track as instrumental.');
      if (!res.lyrics) return setMessage('No lyrics found. Try a different spelling or import an .lrc file.');
      setLyrics(res.lyrics);
      setSourceLabel(`LRCLIB${res.source === 'cache' ? ' (cached)' : ''}: ${artist} – ${title}`);
      setPos(0);
      setMessage(null);
    } catch (e) {
      setMessage(e instanceof Error ? `Lookup failed: ${e.message}` : 'Lookup failed. Check your connection.');
    }
  }

  async function importFile(file: File) {
    try {
      if (!/\.(lrc|txt)$/i.test(file.name)) throw new Error('Choose an .lrc or .txt file.');
      const parsed = parseLrc(await file.text());
      if (parsed.lines.length === 0) throw new Error('No lyric lines found in that file.');
      setLyrics(parsed);
      setSourceLabel(`Imported: ${file.name}`);
      setPos(0);
      setMessage(null);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not read that file.');
    }
  }

  return (
    <>
      <h1>Lyrics Studio</h1>
      <p className="sub">Preview and tune how lyrics look. Changes apply instantly and are saved on this device.</p>
      <div className="grid-2">
        <div className="stack">
          <div className="stage">
            <div className="badge">{timingBadge(lyrics)}</div>
            {lyrics.synced
              ? <LyricsView lines={lyrics.lines} position={effective} settings={s} />
              : <div className="empty"><b>Plain lyrics loaded</b>These have no timestamps, so they cannot be synced. Search again or import an .lrc file.</div>}
          </div>
          <div className="row">
            <button className="btn" onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Pause preview' : 'Play preview'}>
              {playing ? <Pause size={16} /> : <Play size={16} />}
            </button>
            <input type="range" min={0} max={duration} step={0.1} value={pos} onChange={(e) => setPos(Number(e.target.value))} aria-label="Preview position" />
            <span className="muted">{sourceLabel}</span>
          </div>
          <Panel title="Find or import lyrics">
            <div className="row" style={{ marginBottom: 10 }}>
              <input type="text" placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
              <input type="text" placeholder="Artist" value={artist} onChange={(e) => setArtist(e.target.value)} />
              <button className="btn" onClick={search}><Search size={14} /> Search</button>
            </div>
            <div className="row">
              <button className="btn ghost" onClick={() => fileRef.current?.click()}><Upload size={14} /> Import .lrc</button>
              <input ref={fileRef} type="file" accept=".lrc,.txt" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void importFile(f); e.target.value = ''; }} />
              {message && <span className="muted" role="status">{message}</span>}
            </div>
          </Panel>
        </div>

        <div className="stack">
          <Panel title="Style"><Segmented options={STYLE_OPTIONS} value={s.style} onChange={(style) => set({ style })} /></Panel>
          <Panel title="Typography">
            <label className="field plain"><span>Font</span>
              <select value={s.fontFamily} onChange={(e) => set({ fontFamily: e.target.value })}>
                {FONT_FAMILIES.map((f) => <option key={f}>{f}</option>)}
              </select>
            </label>
            <div className="field plain"><span>Weight</span>
              <Segmented options={[{ value: 400, label: 'Regular' }, { value: 700, label: 'Bold' }]} value={s.fontWeight >= 600 ? 700 : 400} onChange={(fontWeight) => set({ fontWeight })} />
            </div>
            <div className="field plain"><span>Alignment</span>
              <Segmented options={[{ value: 'left', label: 'Left' }, { value: 'center', label: 'Center' }, { value: 'right', label: 'Right' }]} value={s.align} onChange={(align) => set({ align })} />
            </div>
            <Slider label="Size" value={s.fontSize} min={14} max={120} unit="px" onChange={(fontSize) => set({ fontSize })} />
            <Slider label="Letter spacing" value={s.letterSpacing} min={-2} max={12} unit="px" onChange={(letterSpacing) => set({ letterSpacing })} />
            <Slider label="Line height" value={s.lineHeight} min={1} max={2.2} step={0.05} onChange={(lineHeight) => set({ lineHeight })} />
            <Slider label="Opacity" value={s.opacity} min={20} max={100} unit="%" onChange={(opacity) => set({ opacity })} />
            <Slider label="Glow" value={s.glow} min={0} max={100} onChange={(glow) => set({ glow })} />
          </Panel>
          <Panel title="Colours">
            <ColorField label="Active word" value={s.activeColor} onChange={(activeColor) => set({ activeColor })} />
            <ColorField label="Sung words" value={s.inactiveColor} onChange={(inactiveColor) => set({ inactiveColor })} />
            <ColorField label="Upcoming" value={s.upcomingColor} onChange={(upcomingColor) => set({ upcomingColor })} />
          </Panel>
          <Panel title="Timing">
            <Slider label="Sync offset" value={s.offsetMs} min={-5000} max={5000} step={50} unit="ms" onChange={(offsetMs) => set({ offsetMs })} />
            <p className="muted" style={{ margin: 0 }}>Positive values show lyrics earlier. Negative values delay them.</p>
          </Panel>
          {IS_DESKTOP ? <OverlayPanel /> : (
            <DesktopAppPanel title="Desktop overlay">
              The floating lyrics window that sits on top of games and other apps needs the Windows app. In the browser, use the full screen button on the Home page.
            </DesktopAppPanel>
          )}
        </div>
      </div>
    </>
  );
}

function useClockPos(playing: boolean) {
  return usePreviewClock(playing, PREVIEW_SECONDS);
}
