import { useEffect, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { AmbientPreview } from '../components/AmbientPreview';
import { FullscreenButton } from '../components/FullscreenButton';
import { OpenMusicButton } from '../components/WebPlayerPanel';
import { ColorField, Panel, Segmented, Slider } from '../components/Controls';
import { useAmbientOpen } from '../hooks/useAmbientOpen';
import { loadAudioPrefs } from '../services/audio/audioPrefs';
import { startAudio, useAudioStatus } from '../services/audio/audioStore';
import { closeAmbient, errorText, listMonitors, openAmbient, type MonitorInfo } from '../services/overlay/overlayService';
import { DOWNLOAD_URL, IS_DESKTOP } from '../services/platform';
import {
  allPresets, applyPreset, deleteCustomPreset, loadAmbientPrefs, matchingPresetId, saveAmbientPrefs, saveCustomPreset, updateSettings,
} from '../services/visualizer/ambientPrefs';
import { AMBIENT_MODE_LABELS, type AmbientMode, type AmbientPrefs, type AmbientSettings } from '../types/ambient';

const MODE_OPTIONS = (Object.keys(AMBIENT_MODE_LABELS) as AmbientMode[]).map((value) => ({ value, label: AMBIENT_MODE_LABELS[value] }));

export function AmbientStudio() {
  const audio = useAudioStatus();
  const open = useAmbientOpen();
  const [prefs, setPrefs] = useState<AmbientPrefs>(() => loadAmbientPrefs());
  const [monitors, setMonitors] = useState<MonitorInfo[]>([]);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const s = prefs.settings;
  const activePreset = matchingPresetId(prefs);
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (IS_DESKTOP) listMonitors().then(setMonitors, () => undefined);
  }, []);

  async function startWebAudio() {
    setBusy(true);
    setMessage(await startAudio(loadAudioPrefs().deviceName));
    setBusy(false);
  }

  function commit(next: AmbientPrefs) {
    setPrefs(next);
    saveAmbientPrefs(next);
  }
  const set = (patch: Partial<AmbientSettings>) => commit(updateSettings(prefs, patch));

  async function toggleOverlay() {
    setBusy(true);
    setMessage(null);
    try {
      if (open) {
        await closeAmbient();
      } else {
        if (!audio.capturing) {
          const err = await startAudio(loadAudioPrefs().deviceName);
          if (err) {
            setMessage(err);
            return;
          }
        }
        await openAmbient(prefs.monitor, prefs.alwaysOnTop);
      }
    } catch (e) {
      setMessage(errorText(e, 'Could not change the lighting overlay.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1>Ambient Studio</h1>
      <p className="sub">
        {IS_DESKTOP
          ? 'Music-reactive lighting for your whole screen, driven by the real audio your PC is playing.'
          : 'Music-reactive lighting driven by the real audio you play. Go full screen to fill a display with it.'}
      </p>
      <div className="grid-2">
        <div className="stack">
          <div className="stage" ref={stageRef} style={{ padding: 0, minHeight: 300 }}>
            <FullscreenButton target={stageRef} />
            <AmbientPreview settings={s} capturing={audio.capturing} />
            <span className="chip badge">{audio.capturing ? 'Live audio' : 'Demo signal: start capture for real audio'}</span>
          </div>
          <Segmented options={MODE_OPTIONS} value={s.mode} onChange={(mode) => set({ mode })} />
          <Panel title="Presets">
            <div className="swatches">
              {allPresets(prefs).map((p) => (
                <div key={p.id} style={{ position: 'relative' }}>
                  <button className="swatch" style={{ width: '100%' }} aria-pressed={p.id === activePreset} onClick={() => commit(applyPreset(prefs, p.id))}>
                    <div style={{ marginBottom: 8 }}>
                      <i style={{ background: p.settings.primary }} /><i style={{ background: p.settings.secondary }} /><i style={{ background: p.settings.accent }} />
                    </div>
                    {p.name}
                    <div className="muted" style={{ fontSize: 11 }}>{AMBIENT_MODE_LABELS[p.settings.mode]}</div>
                  </button>
                  {p.id.startsWith('custom-') && (
                    <button className="btn ghost" aria-label={`Delete ${p.name}`} style={{ position: 'absolute', top: 6, right: 6, padding: 4 }} onClick={() => commit(deleteCustomPreset(prefs, p.id))}><Trash2 size={13} /></button>
                  )}
                </div>
              ))}
            </div>
            <div className="row" style={{ marginTop: 14 }}>
              <input type="text" placeholder="Name for current look" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
              <button className="btn" onClick={() => { commit(saveCustomPreset(prefs, name)); setName(''); }}>Save preset</button>
            </div>
          </Panel>
        </div>

        <div className="stack">
          {!IS_DESKTOP && (
            <Panel title="Full screen lighting">
              <div className="row" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
                <button className="btn" onClick={() => void stageRef.current?.requestFullscreen().catch(() => undefined)}>Full screen</button>
                {audio.capturing
                  ? <span className="chip ok">● Live audio</span>
                  : <><OpenMusicButton label="Open songs" ghost /><button className="btn ghost" onClick={startWebAudio} disabled={busy}>Use visualizer source</button></>}
              </div>
              <p className="muted" style={{ margin: 0, fontSize: 12, lineHeight: 1.5 }}>
                Press Esc to leave full screen. Lighting over your whole desktop, on top of other apps, needs the{' '}
                <a href={DOWNLOAD_URL} target="_blank" rel="noreferrer">Windows app</a>.
              </p>
              {message && <p className="muted" role="alert" style={{ marginBottom: 0 }}>{message}</p>}
            </Panel>
          )}
          {IS_DESKTOP && <Panel title="Desktop lighting">
            <div className="row" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
              <button className="btn" onClick={toggleOverlay} disabled={busy}>{open ? 'Hide lighting' : 'Show lighting'}</button>
              <span className={open ? 'chip ok' : 'chip'}>{open ? 'Lighting is on' : 'Lighting is off'}</span>
              {audio.capturing && <span className="chip ok">● Audio capture on</span>}
            </div>
            {monitors.length > 1 && (
              <label className="field plain"><span>Display</span>
                <select value={prefs.monitor} disabled={open} onChange={(e) => commit({ ...prefs, monitor: Number(e.target.value) })}>
                  {monitors.map((m) => <option key={m.index} value={m.index}>{`Display ${m.index + 1} (${m.width}×${m.height})${m.isPrimary ? ' · main' : ''}`}</option>)}
                </select>
              </label>
            )}
            <label className="field plain"><span>Black screen</span>
              <input type="checkbox" checked={s.blackout} onChange={(e) => set({ blackout: e.target.checked })} style={{ accentColor: 'var(--violet)', justifySelf: 'start' }} />
            </label>
            {s.blackout && <p className="muted" style={{ fontSize: 12 }}>Black screen covers that display. Double-click it or press Esc to close.</p>}
            <label className="field plain"><span>Always on top</span>
              <input type="checkbox" checked={prefs.alwaysOnTop} disabled={open} onChange={(e) => commit({ ...prefs, alwaysOnTop: e.target.checked })} style={{ accentColor: 'var(--violet)', justifySelf: 'start' }} />
            </label>
            <p className="muted" style={{ margin: '4px 0 0', fontSize: 12, lineHeight: 1.5 }}>
              Unless Black screen is on, the lighting window ignores your mouse, so you can keep working and gaming underneath it. Showing it starts audio capture if it is off. It keeps running while SONIQ is in the tray; use the tray menu or Ctrl + Alt + A to switch it off.
            </p>
            {message && <p className="muted" role="alert" style={{ marginBottom: 0 }}>{message}</p>}
          </Panel>}
          <Panel title="Colours">
            <ColorField label="Primary" value={s.primary} onChange={(primary) => set({ primary })} />
            <ColorField label="Secondary" value={s.secondary} onChange={(secondary) => set({ secondary })} />
            <ColorField label="Accent" value={s.accent} onChange={(accent) => set({ accent })} />
          </Panel>
          <Panel title="Look">
            <Slider label="Intensity" value={s.intensity} min={0} max={100} onChange={(intensity) => set({ intensity })} />
            <Slider label="Opacity" value={s.opacity} min={10} max={100} unit="%" onChange={(opacity) => set({ opacity })} />
            <Slider label="Glow" value={s.glow} min={0} max={100} onChange={(glow) => set({ glow })} />
            <Slider label="Blur" value={s.blur} min={0} max={60} unit="px" onChange={(blur) => set({ blur })} />
            <Slider label="Speed" value={s.speed} min={0.2} max={3} step={0.1} onChange={(speed) => set({ speed })} />
            {s.mode === 'concert' && <Slider label="Beat timing" value={s.beatOffset} min={-200} max={200} step={10} unit="ms" onChange={(beatOffset) => set({ beatOffset })} />}
            {s.mode === 'edge' && <Slider label="Edge depth" value={s.edgeWidth} min={20} max={400} step={10} unit="px" onChange={(edgeWidth) => set({ edgeWidth })} />}
          </Panel>
          <Panel title="Audio response">
            <Slider label="Sensitivity" value={s.sensitivity} min={0.2} max={3} step={0.1} onChange={(sensitivity) => set({ sensitivity })} />
            <Slider label="Bass" value={s.bassResponse} min={0} max={2} step={0.1} onChange={(bassResponse) => set({ bassResponse })} />
            <Slider label="Mid" value={s.midResponse} min={0} max={2} step={0.1} onChange={(midResponse) => set({ midResponse })} />
            <Slider label="Treble" value={s.trebleResponse} min={0} max={2} step={0.1} onChange={(trebleResponse) => set({ trebleResponse })} />
            <Slider label="Smoothing" value={s.smoothing} min={0} max={0.95} step={0.05} onChange={(smoothing) => set({ smoothing })} />
          </Panel>
          <Panel title="Performance">
            <Slider label="FPS limit" value={s.fps} min={15} max={60} step={5} onChange={(fps) => set({ fps })} />
            <Slider label="Quality" value={Math.round(s.renderScale * 100)} min={30} max={100} step={5} unit="%" onChange={(v) => set({ renderScale: v / 100 })} />
            <p className="muted" style={{ margin: 0, fontSize: 12 }}>Lower quality and FPS use less GPU. The overlay draws nothing while the music is silent.</p>
          </Panel>
        </div>
      </div>
    </>
  );
}
