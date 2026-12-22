import { useEffect, useRef, useState } from 'react';

/** rAF clock for the lyrics preview. Stops completely while paused. */
export function usePreviewClock(playing: boolean, loopSeconds: number): [number, (s: number) => void] {
  const [pos, setPos] = useState(0);
  const posRef = useRef(0);
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      posRef.current = (posRef.current + (now - last) / 1000) % loopSeconds;
      last = now;
      setPos(posRef.current);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, loopSeconds]);
  return [pos, (s) => { posRef.current = s; setPos(s); }];
}
