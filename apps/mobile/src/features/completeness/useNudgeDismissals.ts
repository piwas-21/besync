import { useCallback, useEffect, useRef, useState } from 'react';
import type { CompletenessKey } from '../../api/profile';
import { loadDismissals, saveDismissal } from './dismissalStore';
import type { Dismissals } from './model';

export interface NudgeDismissals {
  /** Null until storage has been read (the nudge stays hidden meanwhile). */
  dismissals: Dismissals | null;
  /** Remembers "Not now" for an item, in memory at once and on the device. */
  dismiss: (key: CompletenessKey) => void;
}

/**
 * Reads the "Not now" map from storage once for its owner (the deck) instead of once per card,
 * and keeps it up to date when an item is dismissed.
 */
export function useNudgeDismissals(): NudgeDismissals {
  const [dismissals, setDismissals] = useState<Dismissals | null>(null);
  const latest = useRef<Dismissals | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    void loadDismissals().then((loaded) => {
      if (!mounted.current) return;
      latest.current = loaded;
      setDismissals(loaded);
    });
    return () => {
      mounted.current = false;
    };
  }, []);

  const dismiss = useCallback((key: CompletenessKey) => {
    const previous = latest.current;
    if (!previous) return;
    const now = Date.now();
    const next = { ...previous, [key]: now };
    latest.current = next;
    setDismissals(next);
    void saveDismissal(previous, key, now);
  }, []);

  return { dismissals, dismiss };
}
