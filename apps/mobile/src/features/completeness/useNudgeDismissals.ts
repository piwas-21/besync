import { useCallback, useEffect, useRef, useState } from 'react';
import type { CompletenessKey } from '../../api/profile';
import { useAuth } from '../../contexts/AuthContext';
import { loadDismissals, saveDismissal } from './dismissalStore';
import type { Dismissals } from './model';

export interface NudgeDismissals {
  /** Null until storage has been read for the signed-in user (the nudge stays hidden meanwhile). */
  dismissals: Dismissals | null;
  /** Remembers "Not now" for an item, in memory at once and on the device. */
  dismiss: (key: CompletenessKey) => void;
}

/**
 * Reads the signed-in user's "Not now" map from storage once for its owner (the deck) instead of
 * once per card, reloads when the user changes, and keeps it up to date when an item is dismissed.
 */
export function useNudgeDismissals(): NudgeDismissals {
  const { user } = useAuth();
  const userId = user?.id === undefined || user?.id === null ? undefined : String(user.id);
  const [dismissals, setDismissals] = useState<Dismissals | null>(null);
  const latest = useRef<Dismissals | null>(null);
  const owner = useRef<string | undefined>(userId);
  owner.current = userId;

  useEffect(() => {
    latest.current = null;
    setDismissals(null);
    if (!userId) return undefined;
    let cancelled = false;
    void loadDismissals(userId).then((loaded) => {
      if (cancelled) return;
      latest.current = loaded;
      setDismissals(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const dismiss = useCallback((key: CompletenessKey) => {
    const id = owner.current;
    const previous = latest.current;
    if (!id || !previous) return;
    const now = Date.now();
    const next = { ...previous, [key]: now };
    latest.current = next;
    setDismissals(next);
    void saveDismissal(id, previous, key, now);
  }, []);

  return { dismissals, dismiss };
}
