import { useCallback, useEffect, useRef, useState } from 'react';
import { discoveryApi, type SavedFilterSettings } from '../../../api/discover';
import {
  clearFilterOverrides,
  clearPendingSync,
  loadFilterOverrides,
  loadPendingSync,
  markFilterSyncPending,
  rebasePendingSync,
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
 * to the device with a "pending" mark that carries the account's own `updatedAt` stamp it was made
 * on top of (and a sequence number); the mark goes away once the account confirmed it. On the next
 * load a pending change (or Reset) is pushed while the account still has that stamp; if the stamp
 * moved, the account was changed from another phone and its copy wins. The device clock is never
 * compared with the account's. Saves are sent one at a time in order, and one that a newer change
 * has overtaken is dropped (the newer one carries the whole state).
 * What an older build left on the device (no mark) moves to the account on the first load.
 *
 * `ready` turns true after the first read so the deck's first feed call already carries them.
 */
export function useDiscoverFilters(userId: string | undefined) {
  const [overrides, setOverrides] = useState<FilterOverrides>({});
  const [ready, setReady] = useState(false);
  /** The one-time "we moved your Vault preferences" notice is waiting (T-222). */
  const [movedNotice, setMovedNotice] = useState(false);
  const owner = useRef(userId);
  /** The newest change made here; an older queued send is dropped. */
  const seq = useRef(0);
  /** Sends one after another. */
  const queue = useRef<Promise<void>>(Promise.resolve());
  /** The account's `updatedAt` as last read or confirmed; undefined while it is not known. */
  const stamp = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    owner.current = userId;
    let alive = true;
    setReady(false);
    stamp.current = undefined;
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
        stamp.current = saved.updatedAt;
        if (alive) setMovedNotice(saved.migratedFromVault === true);
        if (pending && (pending.base === undefined || pending.base === saved.updatedAt)) {
          // A change made here that the account never confirmed, on top of the copy it still has.
          if (pending.reset) {
            await discoveryApi.resetFilterSettings();
            stamp.current = null;
          } else {
            const confirmed = await discoveryApi.saveFilterSettings(device);
            stamp.current = confirmed?.updatedAt ?? null;
          }
          await settle();
          finish(pending.reset ? {} : device);
          return;
        }
        if (!pending && saved.updatedAt === null && hasOverrides(device)) {
          // First load after the update: the device copy becomes the account's.
          const confirmed = await discoveryApi.saveFilterSettings(device);
          stamp.current = confirmed?.updatedAt ?? null;
          await settle();
          finish(device);
          return;
        }
        await settle();
        finish(settingsToOverrides(saved));
      } catch {
        // Offline: what was last chosen here stands in, and stays marked for the next load.
        stamp.current = pending?.base;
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
      await markFilterSyncPending(id, reset, stamp.current);
      queue.current = queue.current.then(async () => {
        if (mine !== seq.current) return;
        try {
          let confirmed: string | null = null;
          if (reset) await discoveryApi.resetFilterSettings();
          else confirmed = (await discoveryApi.saveFilterSettings(next))?.updatedAt ?? null;
          stamp.current = confirmed;
          if (mine === seq.current) {
            await clearFilterOverrides(id);
            await clearPendingSync(id);
          } else {
            // A newer change is waiting: it now builds on the stamp this save produced.
            await rebasePendingSync(id, confirmed);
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

  /** Back to no filters: no overrides left, on screen, on the account and on the device. */
  const reset = useCallback(() => {
    setOverrides({});
    seq.current += 1;
    if (owner.current) sync(owner.current, seq.current, true, {});
  }, [sync]);

  /** The notice was shown: it goes away here and on the account. */
  const acknowledgeMoved = useCallback(() => {
    setMovedNotice(false);
    void discoveryApi.acknowledgeVaultNotice().catch(() => undefined);
  }, []);

  return { overrides, ready, apply, reset, movedNotice, acknowledgeMoved };
}
