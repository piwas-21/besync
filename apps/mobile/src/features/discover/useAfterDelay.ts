import { useEffect, useState } from 'react';

/** Skeletons only show once loading has taken this long; a fast load never flashes one (spec section 1). */
export const SKELETON_DELAY_MS = 300;

/**
 * True once `active` has been true for `delayMs` without a break. A load that ends sooner never
 * turns it on, and it goes off the moment `active` does.
 */
export function useAfterDelay(active: boolean, delayMs: number = SKELETON_DELAY_MS): boolean {
  const [elapsed, setElapsed] = useState(false);
  useEffect(() => {
    if (!active) {
      setElapsed(false);
      return undefined;
    }
    const timer = setTimeout(() => setElapsed(true), delayMs);
    return () => clearTimeout(timer);
  }, [active, delayMs]);
  return active && elapsed;
}
