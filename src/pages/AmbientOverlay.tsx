import { useEffect, useRef, useState } from 'react';
import { getLatestFrame, initAudio } from '../services/audio/audioStore';
import { getSystemPrefs, withGamingLimits } from '../services/system/systemPrefs';
import { AmbientRenderer } from '../services/visualizer/ambientEngine';
import { AMBIENT_PREFS_KEY, loadAmbientPrefs } from '../services/visualizer/ambientPrefs';

const IDLE_INTERVAL_MS = 200;

/** Full-screen lighting window. Click-through; draws only while there is sound. */
export function AmbientOverlay() {
  const [prefs, setPrefs] = useState(() => loadAmbientPrefs());
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const settingsRef = useRef(prefs.settings);

  useEffect(() => {
    settingsRef.current = prefs.settings;
  }, [prefs]);

  useEffect(() => {
    const ready = initAudio();
    return () => {
      void ready.then((off) => off());
    };
  }, []);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === AMBIENT_PREFS_KEY) setPrefs(loadAmbientPrefs());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const renderer = new AmbientRenderer();
    let raf = 0;
    let last = performance.now();
    let idle = false;

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const s = withGamingLimits(settingsRef.current, getSystemPrefs().gamingMode);
      const minGap = idle ? IDLE_INTERVAL_MS : 1000 / s.fps;
      if (now - last < minGap) return;
      const dt = (now - last) / 1000;
      last = now;
      const w = Math.max(1, Math.round(canvas.clientWidth * s.renderScale));
      const h = Math.max(1, Math.round(canvas.clientHeight * s.renderScale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      idle = !renderer.draw(ctx, w, h, s.renderScale, getLatestFrame(), s, dt);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const { blur, opacity } = prefs.settings;
  // The canvas extends past the window by the blur radius so edges stay bright.
  return (
    <div className="ambient-root">
      <canvas
        ref={canvasRef}
        className="ambient-canvas"
        style={{
          left: -blur,
          top: -blur,
          width: `calc(100vw + ${blur * 2}px)`,
          height: `calc(100vh + ${blur * 2}px)`,
          filter: blur ? `blur(${blur}px)` : undefined,
          opacity: opacity / 100,
        }}
      />
    </div>
  );
}
