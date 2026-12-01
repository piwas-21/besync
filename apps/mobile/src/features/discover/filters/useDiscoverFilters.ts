import { useCallback, useEffect, useRef, useState } from 'react';
import { discoveryApi, type SavedFilterSettings } from '../../../api/discover';
import { clearFilterOverrides, loadFilterOverrides, sanitizeOverrides, saveFilterOverrides } from './storage';
import type { FilterOverrides } from './types';

const hasOverrides = (o: FilterOverrides): boolean => Object.keys(o).length > 0;

/** The saved account settings as overrides (same shape the feed takes); nothing saved = none. */
export function settingsToOverrides(saved: SavedFilterSettings): FilterOverrides {
  if (saved.updatedAt === null) return {};
  return sanitizeOverrides({ ...saved.filters, dealbreakers: saved.dealbreakers, runOut: saved.runOut });
}

/**
 * The person's filters for this account (T-217): read from the server once, saved there on change,
 * so they follow the account to a new phone. What an older build left on this device moves to the
 * account on the first load and is then cleared. If the server cannot be reached the device copy
 * stands in, and a save that fails is kept on the device and moves next time.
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
    const finish = (value: FilterOverrides) => {
      if (!alive) return;
      setOverrides(value);
      setReady(true);
    };
    void (async () => {
      const device = await loadFilterOverrides(userId);
      try {
        const saved = await discoveryApi.getFilterSettings();
        if (saved.updatedAt === null && hasOverrides(device)) {
          // First load after the update: the device copy becomes the account's.
          await discoveryApi.saveFilterSettings(device);
          await clearFilterOverrides(userId);
          finish(device);
          return;
        }
        if (hasOverrides(device)) await clearFilterOverrides(userId);
        finish(settingsToOverrides(saved));
      } catch {
        finish(device);
      }
    })();
    return () => {
      alive = false;
    };
  }, [userId]);

  const apply = useCallback((next: FilterOverrides) => {
    setOverrides(next);
    const id = owner.current;
    if (!id) return;
    discoveryApi
      .saveFilterSettings(next)
      .then(() => clearFilterOverrides(id))
      .catch(() => saveFilterOverrides(id, next));
  }, []);

  /** Back to the Vault's values: no overrides left, on screen, on the account and on the device. */
  const reset = useCallback(() => {
    setOverrides({});
    const id = owner.current;
    if (!id) return;
    void clearFilterOverrides(id);
    discoveryApi.resetFilterSettings().catch(() => undefined);
  }, []);

  return { overrides, ready, apply, reset };
}

/**
 * Drops the previous user's device copy when the signed-in user goes away or changes (logout,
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
