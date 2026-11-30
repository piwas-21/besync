import { useCallback, useEffect, useRef, useState } from 'react';
import { clearFilterOverrides, loadFilterOverrides, saveFilterOverrides } from './storage';
import type { FilterOverrides } from './types';

/**
 * The person's own filter overrides for this user: loaded from the device once, saved on change.
 * `ready` turns true after the first read so the deck's first feed call already carries them.
 */
export function useDiscoverFilters(userId: string | undefined) {
  const [overrides, setOverrides] = useState<FilterOverrides>({});
  const [ready, setReady] = useState(false);
  const owner = useRef(userId);

  useEffect(() => {
    owner.current = userId;
    let alive = true;
    setReady(false);
    if (!userId) {
      setOverrides({});
      setReady(true);
      return undefined;
    }
    void loadFilterOverrides(userId).then((loaded) => {
      if (!alive) return;
      setOverrides(loaded);
      setReady(true);
    });
    return () => {
      alive = false;
    };
  }, [userId]);

  const apply = useCallback((next: FilterOverrides) => {
    setOverrides(next);
    if (owner.current) void saveFilterOverrides(owner.current, next);
  }, []);

  /** Back to the Vault's values: no overrides left, on screen and on the device. */
  const reset = useCallback(() => {
    setOverrides({});
    if (owner.current) void clearFilterOverrides(owner.current);
  }, []);

  return { overrides, ready, apply, reset };
}

/**
 * Drops the previous user's overrides when the signed-in user goes away or changes (logout,
 * a 401 that ends the session, account deletion): the same trigger as the other per-user state.
 */
export function useClearFiltersOnSignOut(userId: string | undefined): void {
  const previous = useRef<string | undefined>(undefined);
  useEffect(() => {
    const before = previous.current;
    previous.current = userId;
    if (before && before !== userId) void clearFilterOverrides(before);
  }, [userId]);
}
