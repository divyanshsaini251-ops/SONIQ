import { useEffect, useRef } from 'react';
import { useAlbumColors } from '../hooks/useAlbumColors';
import { getLatestFrame } from '../services/audio/audioStore';
import { getSystemPrefs, withGamingLimits } from '../services/system/systemPrefs';
import { AmbientRenderer, demoLevels } from '../services/visualizer/ambientEngine';
import type { AmbientSettings } from '../types/ambient';

/** In-dashboard preview. Uses real audio when capturing, otherwise a labelled demo signal. */
export function AmbientPreview({ settings, capturing }: { settings: AmbientSettings; capturing: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const settingsRef = useRef(settings);

  const album = useAlbumColors(settings.mode === 'album');

  useEffect(() => {
    settingsRef.current = { ...settings, ...album };
  }, [settings, album]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const renderer = new AmbientRenderer();
    let raf = 0;
    let last = performance.now();
    let clock = 0;

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const s = withGamingLimits(settingsRef.current, getSystemPrefs().gamingMode);
      if (now - last < 1000 / s.fps) return;
      const dt = (now - last) / 1000;
      last = now;
      clock += dt;
      const w = Math.max(1, Math.round(canvas.clientWidth * s.renderScale));
      const h = Math.max(1, Math.round(canvas.clientHeight * s.renderScale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const frame = capturing ? getLatestFrame() : demoLevels(clock);
      renderer.draw(ctx, w, h, s.renderScale, frame, s, dt);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [capturing]);

  return (
    <canvas
      ref={canvasRef}
      className="ambient-preview"
      aria-label="Lighting preview"
      style={{ filter: settings.blur && settings.mode !== 'concert' ? `blur(${Math.round(settings.blur * 0.4)}px)` : undefined, opacity: settings.opacity / 100, background: settings.blackout ? '#000' : undefined }}
    />
  );
}
