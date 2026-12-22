import { useEffect, useRef } from 'react';
import { getLatestFrame } from '../services/audio/audioStore';
import type { AudioFrame } from '../types/audio';

const METERS: { key: keyof Pick<AudioFrame, 'volume' | 'bass' | 'mid' | 'treble' | 'beat'>; label: string }[] = [
  { key: 'volume', label: 'Volume' },
  { key: 'bass', label: 'Bass' },
  { key: 'mid', label: 'Mid' },
  { key: 'treble', label: 'Treble' },
  { key: 'beat', label: 'Beat' },
];

/** Level meters. Updated by direct DOM writes so no React re-render happens per frame. */
export function Meters({ active }: { active: boolean }) {
  const fills = useRef<(HTMLDivElement | null)[]>([]);
  useEffect(() => {
    const paint = (frame: ReturnType<typeof getLatestFrame>) =>
      METERS.forEach((m, i) => {
        const el = fills.current[i];
        if (el) el.style.width = `${Math.round((frame ? frame[m.key] : 0) * 100)}%`;
      });
    if (!active) {
      paint(null);
      return;
    }
    let raf = 0;
    const tick = () => {
      paint(getLatestFrame());
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active]);

  return (
    <div>
      {METERS.map((m, i) => (
        <div key={m.key} className="field plain" style={{ marginBottom: 8 }}>
          <span>{m.label}</span>
          <div className="bar"><div ref={(el) => { fills.current[i] = el; }} className="meter-fill" /></div>
        </div>
      ))}
    </div>
  );
}
