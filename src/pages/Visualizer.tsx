import { useEffect, useRef, useState } from 'react';
import { Play, Square } from 'lucide-react';
import { Meters } from '../components/Meters';
import { Panel, Segmented, Slider } from '../components/Controls';
import { listAudioDevices, setAudioConfig } from '../services/audio/audioService';
import { loadAudioPrefs, saveAudioPrefs, type AudioPrefs } from '../services/audio/audioPrefs';
import { getLatestFrame, startAudio, stopAudio, useAudioStatus } from '../services/audio/audioStore';
import { drawVisualizer, type VisualizerMode } from '../services/visualizer/renderers';
import { MIC_SOURCE, PLAYER_SOURCE } from '../services/audio/webAudio';
import { IS_DESKTOP } from '../services/platform';
import { capFps, getSystemPrefs } from '../services/system/systemPrefs';
import type { AudioDevice } from '../types/audio';

const MODES: { value: VisualizerMode; label: string }[] = [
  { value: 'bars', label: 'Spectrum Bars' },
  { value: 'circular', label: 'Circular Spectrum' },
  { value: 'waveform', label: 'Waveform' },
];

export function Visualizer() {
  const status = useAudioStatus();
  const [prefs, setPrefs] = useState<AudioPrefs>(() => loadAudioPrefs());
  const [devices, setDevices] = useState<AudioDevice[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const prefsRef = useRef(prefs);

  useEffect(() => {
    prefsRef.current = prefs;
  }, [prefs]);

  useEffect(() => {
    listAudioDevices().then(setDevices, (e: unknown) => setMessage(e instanceof Error ? e.message : String(e)));
  }, []);

  function update(patch: Partial<AudioPrefs>) {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    saveAudioPrefs(next);
    if ('sensitivity' in patch || 'smoothing' in patch || 'fps' in patch) {
      void setAudioConfig({ sensitivity: next.sensitivity, smoothing: next.smoothing, fps: next.fps }).catch(() => undefined);
    }
  }

  async function toggle() {
    setBusy(true);
    setMessage(null);
    if (status.capturing) {
      await stopAudio();
    } else {
      await setAudioConfig({ sensitivity: prefs.sensitivity, smoothing: prefs.smoothing, fps: prefs.fps }).catch(() => undefined);
      setMessage(await startAudio(prefs.deviceName));
    }
    setBusy(false);
  }

  const capturing = status.capturing;
  const mode = prefs.mode;

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    let w = 0;
    let h = 0;
    let raf = 0;
    let last = 0;

    const draw = () => drawVisualizer(ctx, mode, capturing ? getLatestFrame() : null, w, h);
    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw();
    };
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 1000 / capFps(prefsRef.current.fps, getSystemPrefs().gamingMode)) return;
      last = now;
      draw();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    if (capturing) raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [mode, capturing]);

  return (
    <>
      <h1>Visualizer</h1>
      <p className="sub">
        {IS_DESKTOP
          ? 'Live graphics from the sound your PC is playing.'
          : 'Live graphics from the SONIQ player, a shared browser tab or screen, or your microphone.'}
        {' '}Audio is analysed on this device and is never saved or sent anywhere.
      </p>
      <div className="grid-2">
        <div className="stack">
          <div className="stage" style={{ padding: 0 }}>
            <canvas ref={canvasRef} className="viz-canvas" aria-label="Audio visualization" />
            {!capturing && <div className="empty viz-hint"><b>Capture is off</b>{IS_DESKTOP ? 'Press Start capture, then play music in any app.' : 'Open songs, or pick another source and press Start capture.'}</div>}
          </div>
          <Segmented options={MODES} value={mode} onChange={(m) => update({ mode: m })} />
        </div>
        <div className="stack">
          <Panel title="Capture">
            <label className="field plain"><span>{IS_DESKTOP ? 'Output device' : 'Audio source'}</span>
              <select value={prefs.deviceName ?? ''} disabled={capturing} onChange={(e) => update({ deviceName: e.target.value || null })}>
                <option value="">{IS_DESKTOP ? 'System default' : PLAYER_SOURCE}</option>
                {devices.map((d) => <option key={d.name} value={d.name}>{d.name}{d.isDefault ? ' (default)' : ''}</option>)}
              </select>
            </label>
            <div className="row">
              <button className="btn" onClick={toggle} disabled={busy}>
                {capturing ? <><Square size={14} /> Stop capture</> : <><Play size={14} /> Start capture</>}
              </button>
              {capturing
                ? <span className="chip ok" role="status">● Capturing {status.device} · {Math.round(status.sampleRate / 100) / 10} kHz</span>
                : <span className="chip">Not capturing</span>}
            </div>
            {!IS_DESKTOP && prefs.deviceName && !capturing && (
              <p className="muted" style={{ margin: '10px 0 0', fontSize: 12, lineHeight: 1.5 }}>
                {prefs.deviceName === MIC_SOURCE
                  ? 'Your browser will ask for microphone permission.'
                  : 'Your browser will ask what to share. Pick a tab (or your entire screen on Windows) and turn on "Share audio".'}
              </p>
            )}
            {(message ?? status.lastError) && !capturing && <p className="muted" role="alert" style={{ marginBottom: 0 }}>{message ?? status.lastError}</p>}
          </Panel>
          <Panel title="Response">
            <Slider label="Sensitivity" value={prefs.sensitivity} min={0.1} max={4} step={0.1} onChange={(sensitivity) => update({ sensitivity })} />
            <Slider label="Smoothing" value={prefs.smoothing} min={0} max={0.95} step={0.05} onChange={(smoothing) => update({ smoothing })} />
            <Slider label="FPS limit" value={prefs.fps} min={15} max={120} step={5} onChange={(fps) => update({ fps })} />
          </Panel>
          <Panel title="Levels"><Meters active={capturing} /></Panel>
        </div>
      </div>
    </>
  );
}
