import { useCallback, useEffect, useRef, useState } from 'react';
import { discoveryApi, type SavedFilterSettings } from '../../../api/discover';
import {
  clearFilterOverrides,
  clearPendingSync,
  loadFilterOverrides,
  loadPendingSync,
  markFilterSyncPending,
  sanitizeOverrides,
  saveFilterOverrides,
} from './storage';
import type { FilterOverrides } from './types';

const hasOverrides = (o: FilterOverrides): boolean => Object.keys(o).length > 0;

/** The saved account settings as overrides (same shape the feed takes); nothing saved = none. */
export function settingsToOverrides(saved: SavedFilterSettings): FilterOverrides {
  if (saved.updatedAt === null) return {};
  return sanitizeOverrides({ ...saved.filters, dealbreakers: saved.dealbreakers, runOut: saved.runOut });
}

/**
 * The person's filters for this account (T-217): read from the server once, saved there on change,
 * so they follow the account to a new phone.
 *
 * Nothing is lost when the account cannot be reached. Every change and every Reset is first written
 * to the device with a "pending" mark (and its time); the mark goes away once the account confirmed
 * it. On the next load a pending change that is newer than the account's copy is pushed, a pending
 * Reset is replayed, and an account copy that is newer wins. Saves are sent one at a time in order,
 * and one that a newer change has overtaken is dropped (the newer one carries the whole state).
 * What an older build left on the device (no mark) moves to the account on the first load.
 *
 * `ready` turns true after the first read so the deck's first feed call already carries them.
 */
export function useDiscoverFilters(userId: string | undefined) {
  const [overrides, setOverrides] = useState<FilterOverrides>({});
  const [ready, setReady] = useState(false);
  const owner = useRef(userId);
  /** The newest change made here; an older queued send is dropped. */
  const seq = useRef(0);
  /** Sends one after another. */
  const queue = useRef<Promise<void>>(Promise.resolve());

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
    const settle = async () => {
      await clearFilterOverrides(userId);
      await clearPendingSync(userId);
    };
    void (async () => {
      const device = await loadFilterOverrides(userId);
      const pending = await loadPendingSync(userId);
      try {
        const saved = await discoveryApi.getFilterSettings();
        const accountAt = saved.updatedAt ? Date.parse(saved.updatedAt) : 0;
        if (pending && pending.at > accountAt) {
          // A change made here that the account never confirmed, and it is the newer one.
          if (pending.reset) await discoveryApi.resetFilterSettings();
          else await discoveryApi.saveFilterSettings(device);
          await settle();
          finish(pending.reset ? {} : device);
          return;
        }
        if (!pending && saved.updatedAt === null && hasOverrides(device)) {
          // First load after the update: the device copy becomes the account's.
          await discoveryApi.saveFilterSettings(device);
          await settle();
          finish(device);
          return;
        }
        await settle();
        finish(settingsToOverrides(saved));
      } catch {
        // Offline: what was last chosen here stands in, and stays marked for the next load.
        finish(pending?.reset ? {} : device);
      }
    })();
    return () => {
      alive = false;
    };
  }, [userId]);

  /** Marks the change pending on the device, then sends it in order; the mark ends when confirmed. */
  const sync = useCallback((id: string, mine: number, reset: boolean, next: FilterOverrides) => {
    void (async () => {
      if (reset) await clearFilterOverrides(id);
      else await saveFilterOverrides(id, next);
      await markFilterSyncPending(id, reset);
      queue.current = queue.current.then(async () => {
        if (mine !== seq.current) return;
        try {
          if (reset) await discoveryApi.resetFilterSettings();
          else await discoveryApi.saveFilterSettings(next);
          if (mine === seq.current) {
            await clearFilterOverrides(id);
            await clearPendingSync(id);
          }
        } catch {
          // Stays pending: pushed on the next load.
        }
      });
    })();
  }, []);

  const apply = useCallback(
    (next: FilterOverrides) => {
      setOverrides(next);
      seq.current += 1;
      if (owner.current) sync(owner.current, seq.current, false, next);
    },
    [sync],
  );

  /** Back to the Vault's values: no overrides left, on screen, on the account and on the device. */
  const reset = useCallback(() => {
    setOverrides({});
    seq.current += 1;
    if (owner.current) sync(owner.current, seq.current, true, {});
  }, [sync]);

  return { overrides, ready, apply, reset };
}
