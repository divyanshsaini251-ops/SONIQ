import { useEffect, useState, type RefObject } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';

/** Toggles browser full screen for one element. Hidden where full screen is unsupported. */
export function FullscreenButton({ target }: { target: RefObject<HTMLElement> }) {
  const [active, setActive] = useState(false);
  useEffect(() => {
    const onChange = () => setActive(document.fullscreenElement === target.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, [target]);

  if (typeof document === 'undefined' || !document.fullscreenEnabled) return null;
  const toggle = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void target.current?.requestFullscreen().catch(() => undefined);
  };
  return (
    <button className="icon-btn fullscreen-btn" onClick={toggle} aria-label={active ? 'Exit full screen' : 'Full screen'} title={active ? 'Exit full screen' : 'Full screen'}>
      {active ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
    </button>
  );
}
