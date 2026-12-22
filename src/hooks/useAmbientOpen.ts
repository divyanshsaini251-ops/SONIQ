import { useEffect, useState } from 'react';
import { isAmbientOpen, subscribeAmbientState } from '../services/overlay/overlayService';

/** Whether the lighting overlay window currently exists. */
export function useAmbientOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let alive = true;
    let off: (() => void) | undefined;
    isAmbientOpen().then((v) => alive && setOpen(v), () => undefined);
    subscribeAmbientState((v) => setOpen(v)).then(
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
