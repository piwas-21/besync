import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { discoveryApi, type FilterAccess, type SavedFilterSettings } from '../../../api/discover';
import { isPremiumRequired, NO_ACCESS, toWire } from './premiumAccess';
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

/** The access answer inside a settings response; an older server (or a bare answer) means nothing is Premium. */
const accessOf = (saved: SavedFilterSettings | undefined): FilterAccess =>
  saved && Array.isArray(saved.premiumKeys) ? { premiumKeys: saved.premiumKeys, premium: saved.premium === true } : NO_ACCESS;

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
  /** Which filters are Premium and whether this person has it, as the server last said (T-228). */
  const [access, setAccess] = useState<FilterAccess>(NO_ACCESS);
  const accessRef = useRef<FilterAccess>(NO_ACCESS);
  /** Takes the access from a server answer (a bare answer without it changes nothing); returns what stands now. */
  const adopt = useCallback((saved: SavedFilterSettings | undefined): FilterAccess => {
    if (!Array.isArray(saved?.premiumKeys)) return accessRef.current;
    const next = accessOf(saved);
    accessRef.current = next;
    setAccess(next);
    return next;
  }, []);

  useEffect(() => {
    owner.current = userId;
    let alive = true;
    setReady(false);
    stamp.current = undefined;
    accessRef.current = NO_ACCESS;
    setAccess(NO_ACCESS);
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
    /** Re-reads the account (after a 403) and adopts it: its values, its stamp and its Premium answer. */
    const readAccount = async (): Promise<FilterOverrides> => {
      try {
        const saved = await discoveryApi.getFilterSettings();
        stamp.current = saved.updatedAt;
        adopt(saved);
        return settingsToOverrides(saved);
      } catch {
        return {};
      }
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
        const known = adopt(saved);
        if (alive) setMovedNotice(saved.migratedFromVault === true);
        if (pending && (pending.base === undefined || pending.base === saved.updatedAt)) {
          // A change made here that the account never confirmed, on top of the copy it still has.
          if (pending.reset) {
            await discoveryApi.resetFilterSettings();
            stamp.current = null;
          } else {
            const confirmed = await discoveryApi.saveFilterSettings(toWire(device, known));
            stamp.current = confirmed?.updatedAt ?? null;
          }
          await settle();
          finish(pending.reset ? {} : device);
          return;
        }
        if (!pending && saved.updatedAt === null && hasOverrides(device)) {
          // First load after the update: the device copy becomes the account's.
          const confirmed = await discoveryApi.saveFilterSettings(toWire(device, known));
          stamp.current = confirmed?.updatedAt ?? null;
          await settle();
          finish(device);
          return;
        }
        await settle();
        finish(settingsToOverrides(saved));
      } catch (error) {
        if (isPremiumRequired(error)) {
          // The account refused what the device had: take the account's copy, never retry.
          await settle();
          finish(await readAccount());
          return;
        }
        // Offline: what was last chosen here stands in, and stays marked for the next load.
        stamp.current = pending?.base;
        finish(pending?.reset ? {} : device);
      }
    })();
    return () => {
      alive = false;
    };
  }, [userId, adopt]);

  /**
   * The account refused a Premium value (403 PREMIUM_FILTER_REQUIRED): drop the pending mark, read the
   * account's copy and its Premium answer, and show that. Never retried, so it cannot loop.
   */
  const takeAccountCopy = useCallback(
    async (id: string) => {
      await clearFilterOverrides(id);
      await clearPendingSync(id);
      try {
        const saved = await discoveryApi.getFilterSettings();
        stamp.current = saved.updatedAt;
        adopt(saved);
        if (owner.current === id) setOverrides(settingsToOverrides(saved));
      } catch {
        // Offline: the next load reads it.
      }
    },
    [adopt],
  );

  /** Marks the change pending on the device, then sends it in order; the mark ends when confirmed. */
  const sync = useCallback(
    (id: string, mine: number, reset: boolean, next: FilterOverrides, clear: readonly string[]) => {
      void (async () => {
        if (reset) await clearFilterOverrides(id);
        else await saveFilterOverrides(id, next);
        await markFilterSyncPending(id, reset, stamp.current);
        queue.current = queue.current.then(async () => {
          if (mine !== seq.current) return;
          try {
            let confirmed: string | null = null;
            if (reset) await discoveryApi.resetFilterSettings();
            else {
              // Without Premium the body carries no Premium value; `clear` names the paused ones removed.
              const body = toWire(next, accessRef.current);
              const saved =
                clear.length > 0
                  ? await discoveryApi.saveFilterSettings(body, clear)
                  : await discoveryApi.saveFilterSettings(body);
              confirmed = saved?.updatedAt ?? null;
              adopt(saved);
            }
            stamp.current = confirmed;
            if (mine === seq.current) {
              await clearFilterOverrides(id);
              await clearPendingSync(id);
            } else {
              // A newer change is waiting: it now builds on the stamp this save produced.
              await rebasePendingSync(id, confirmed);
            }
          } catch (error) {
            if (isPremiumRequired(error)) await takeAccountCopy(id);
            // Otherwise it stays pending: pushed on the next load.
          }
        });
      })();
    },
    [adopt, takeAccountCopy],
  );

  const apply = useCallback(
    (next: FilterOverrides, cleared: readonly string[] = []) => {
      setOverrides(next);
      seq.current += 1;
      if (owner.current) sync(owner.current, seq.current, false, next, cleared);
    },
    [sync],
  );

  /** Back to no filters: no overrides left, on screen, on the account and on the device. */
  const reset = useCallback(() => {
    setOverrides({});
    seq.current += 1;
    if (owner.current) sync(owner.current, seq.current, true, {}, []);
  }, [sync]);

  /** The notice was shown: it goes away here and on the account. */
  const acknowledgeMoved = useCallback(() => {
    setMovedNotice(false);
    void discoveryApi.acknowledgeVaultNotice().catch(() => undefined);
  }, []);

  /** Asks the account again who has Premium (the sheet does this each time it opens). */
  const refreshAccess = useCallback(() => {
    discoveryApi
      .getFilterSettings()
      .then((saved) => adopt(saved))
      .catch(() => undefined);
  }, [adopt]);

  /** What the feed and the count carry: the person's overrides without Premium values they cannot use. */
  const feedParams = useMemo(() => toWire(overrides, access), [overrides, access]);

  return { overrides, feedParams, access, refreshAccess, ready, apply, reset, movedNotice, acknowledgeMoved };
}
