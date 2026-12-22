import { useEffect, useState } from 'react';
import { Panel, Slider } from './Controls';
import { useOverlayOpen } from '../hooks/useOverlayOpen';
import {
  loadOverlayPrefs, OVERLAY_PREFS_KEY, saveOverlayPrefs, type OverlayPrefs,
} from '../services/overlay/overlayPrefs';
import {
  applyOverlay, closeOverlay, errorText, listMonitors, moveOverlayToMonitor, openOverlay, type MonitorInfo,
} from '../services/overlay/overlayService';

function Check({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="field plain" style={{ alignItems: 'start' }}>
      <span>{label}</span>
      <span>
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} style={{ accentColor: 'var(--violet)' }} />
        {hint && <span className="muted" style={{ marginLeft: 8, fontSize: 12 }}>{hint}</span>}
      </span>
    </label>
  );
}

export function OverlayPanel() {
  const open = useOverlayOpen();
  const [prefs, setPrefs] = useState<OverlayPrefs>(() => loadOverlayPrefs());
  const [monitors, setMonitors] = useState<MonitorInfo[]>([]);
  const [monitorIndex, setMonitorIndex] = useState(0);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    listMonitors().then(setMonitors, () => undefined);
  }, []);

  // The overlay saves its own position and size when you drag or resize it.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== OVERLAY_PREFS_KEY) return;
      const saved = loadOverlayPrefs();
      setPrefs((p) => ({ ...saved, clickThrough: p.clickThrough, opacity: p.opacity, alwaysOnTop: p.alwaysOnTop, locked: p.locked }));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  function update(patch: Partial<OverlayPrefs>) {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    saveOverlayPrefs(next);
    if (open) void applyOverlay(next).catch(() => undefined);
  }

  async function toggle() {
    setMessage(null);
    try {
      if (open) await closeOverlay();
      else await openOverlay(prefs);
    } catch (e) {
      setMessage(errorText(e, 'Could not change the overlay.'));
    }
  }

  async function moveHere() {
    setMessage(null);
    try {
      await moveOverlayToMonitor(monitorIndex, prefs.width, prefs.height);
    } catch (e) {
      setMessage(errorText(e, 'Could not move the overlay.'));
    }
  }

  return (
    <Panel title="Desktop overlay">
      <div className="row" style={{ marginBottom: 14 }}>
        <button className="btn" onClick={toggle}>{open ? 'Hide overlay' : 'Show overlay'}</button>
        <span className={open ? 'chip ok' : 'chip'}>{open ? 'Overlay is on' : 'Overlay is off'}</span>
      </div>
      <Check label="Always on top" checked={prefs.alwaysOnTop} onChange={(alwaysOnTop) => update({ alwaysOnTop })} />
      <Check label="Lock" hint="No dragging or resizing" checked={prefs.locked} onChange={(locked) => update({ locked })} />
      <Check label="Click-through" hint="Mouse passes through; resets on restart" checked={prefs.clickThrough} onChange={(clickThrough) => update({ clickThrough })} />
      <Slider label="Opacity" value={prefs.opacity} min={20} max={100} unit="%" onChange={(opacity) => update({ opacity })} />
      <Slider label="Width" value={prefs.width} min={300} max={3000} step={10} unit="px" onChange={(width) => update({ width })} />
      <Slider label="Height" value={prefs.height} min={100} max={800} step={10} unit="px" onChange={(height) => update({ height })} />
      {monitors.length > 1 && (
        <div className="row" style={{ marginTop: 6 }}>
          <select value={monitorIndex} onChange={(e) => setMonitorIndex(Number(e.target.value))} aria-label="Display">
            {monitors.map((m) => <option key={m.index} value={m.index}>{`Display ${m.index + 1} (${m.width}×${m.height})${m.isPrimary ? ' · main' : ''}`}</option>)}
          </select>
          <button className="btn ghost" disabled={!open} onClick={moveHere}>Move here</button>
        </div>
      )}
      <p className="muted" style={{ margin: '12px 0 0', fontSize: 12, lineHeight: 1.5 }}>
        Drag the overlay to move it and drag its edges to resize. Hover over it for lock, dashboard and close buttons. With click-through on, turn it off here to use the overlay again.
      </p>
      {message && <p className="muted" role="alert" style={{ marginBottom: 0 }}>{message}</p>}
    </Panel>
  );
}
