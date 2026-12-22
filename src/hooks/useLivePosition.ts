import { useEffect, useState } from 'react';
import { interpolatePosition, type PlaybackSnapshot } from '../services/lyrics/sync';

/** Smooth playback position. The animation loop runs only while playing. */
export function useLivePosition(snapshot: PlaybackSnapshot | null, durationSec: number): number {
  const [pos, setPos] = useState(0);
  useEffect(() => {
    if (!snapshot) {
      setPos(0);
      return;
    }
    if (!snapshot.playing) {
      setPos(snapshot.position);
      return;
    }
    let raf = 0;
    const tick = () => {
      setPos(interpolatePosition(snapshot, performance.now(), durationSec));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [snapshot, durationSec]);
  return pos;
}
