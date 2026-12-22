import { useEffect, useState } from 'react';
import { isOverlayOpen, subscribeOverlayState } from '../services/overlay/overlayService';

/** Whether the lyrics overlay window currently exists. */
export function useOverlayOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let alive = true;
    let off: (() => void) | undefined;
    isOverlayOpen().then((v) => alive && setOpen(v), () => undefined);
    subscribeOverlayState((v) => setOpen(v)).then(
      (fn) => {
        if (alive) off = fn;
        else fn();
      },
      () => undefined,
    );
    return () => {
      alive = false;
      off?.();
    };
  }, []);
  return open;
}
