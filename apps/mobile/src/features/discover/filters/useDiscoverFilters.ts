import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { discoveryApi, type FilterAccess, type SavedFilterSettings } from '../../../api/discover';
import { loadFilters } from './loadFilters';
import { clearPendingSync, markFilterSyncPending, rebasePendingSync } from './pendingSync';
import { accumulateClears, isPremiumRequired, NO_ACCESS, toWire, withKeptPaused } from './premiumAccess';
import { pushOverrides } from './replayPending';
import { accessOf, afterReset, settingsToOverrides } from './savedSettings';
import { clearFilterOverrides, saveFilterOverrides } from './storage';
import type { FilterOverrides } from './types';

/**
 * The person's filters for this account (T-217): read from the server once, saved there on change,
 * so they follow the account to a new phone.
 *
 * Nothing is lost when the account cannot be reached. Every change and every Reset is first written
 * to the device with a "pending" mark that carries the account's own `updatedAt` stamp it was made
 * on top of (and a sequence number, and the paused Premium keys removed so far); the mark goes away
 * once the account confirmed it. On the next load a pending change (or Reset) is pushed while the
 * account still has that stamp; if the stamp moved, the account was changed from another phone and
 * its copy wins. The device clock is never compared with the account's. Saves are sent one at a
 * time in order, and one that a newer change has overtaken is dropped (the newer one carries the
 * whole state, and every removed paused key until a save is confirmed).
 * Every answer is reconciled: paused values the account kept (no Premium) stay, even past a Reset.
 * What an older build left on the device (no mark) moves to the account on the first load.
 *
 * `ready` turns true after the first read so the deck's first feed call already carries them.
 */
export function useDiscoverFilters(userId: string | undefined) {
  const [overrides, setShown] = useState<FilterOverrides>({});
  const shown = useRef<FilterOverrides>({}); // what is on screen, for a change made outside a render
  const setOverrides = useCallback((next: FilterOverrides) => {
    shown.current = next;
    setShown(next);
  }, []);
  const resend = useRef<(next: FilterOverrides) => void>(() => undefined);
  const [ready, setReady] = useState(false);
  const [movedNotice, setMovedNotice] = useState(false); // the one-time Vault-move notice (T-222)
  const owner = useRef(userId);
  const seq = useRef(0); // the newest change made here; an older queued send is dropped
  const queue = useRef<Promise<void>>(Promise.resolve()); // sends one after another
  /** The account's `updatedAt` as last read or confirmed; undefined while it is not known. */
  const stamp = useRef<string | null | undefined>(undefined);
  /** Paused Premium keys removed since the account last confirmed a save. */
  const cleared = useRef<string[]>([]);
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
    cleared.current = [];
    accessRef.current = NO_ACCESS;
    setAccess(NO_ACCESS);
    if (!userId) {
      setOverrides({});
      setReady(true);
      return undefined;
    }
    const onMovedNotice = (waiting: boolean) => {
      if (alive) setMovedNotice(waiting);
    };
    void loadFilters({ userId, stamp, cleared, adopt, onMovedNotice }).then((value) => {
      if (!alive) return;
      setOverrides(value);
      setReady(true);
    });
    return () => {
      alive = false;
    };
  }, [userId, adopt, setOverrides]);

  /**
   * The account refused a Premium value (403 PREMIUM_FILTER_REQUIRED): drop the pending mark, read the
   * account's copy and its Premium answer, and show that. Never retried, so it cannot loop.
   */
  const takeAccountCopy = useCallback(
    async (id: string) => {
      await clearFilterOverrides(id);
      await clearPendingSync(id);
      cleared.current = [];
      try {
        const saved = await discoveryApi.getFilterSettings();
        stamp.current = saved.updatedAt;
        adopt(saved);
        if (owner.current === id) setOverrides(settingsToOverrides(saved));
      } catch {
        // Offline: the next load reads it.
      }
    },
    [adopt, setOverrides],
  );

  /** Sends one change to the account; returns the stamp it produced and the settings the account answered. */
  const send = useCallback(
    async (reset: boolean, next: FilterOverrides, clear: readonly string[]) => {
      if (reset) {
        const answer = await discoveryApi.resetFilterSettings();
        adopt(answer);
        return afterReset(answer);
      }
      // Without Premium the body carries no Premium value; `clear` names the paused ones removed.
      const saved = await pushOverrides(next, accessRef.current, clear);
      adopt(saved);
      return { overrides: saved && settingsToOverrides(saved), stamp: saved?.updatedAt ?? null };
    },
    [adopt],
  );

  /** Marks the change pending on the device, then sends it in order; the mark ends when confirmed. */
  const sync = useCallback(
    (id: string, mine: number, reset: boolean, next: FilterOverrides, clear: readonly string[]) => {
      void (async () => {
        if (reset) await clearFilterOverrides(id);
        else await saveFilterOverrides(id, next);
        await markFilterSyncPending(id, reset, stamp.current, clear);
        queue.current = queue.current.then(async () => {
          if (mine !== seq.current) return;
          try {
            const had = accessRef.current.premium;
            const sent = await send(reset, next, clear);
            stamp.current = sent.stamp;
            // Paused values the account kept but the screen lost (a Reset a Basic edit overtook) come back;
            // a value removed while Premium was still on is never one of them, even if Premium lapsed since.
            const access = { ...accessRef.current, premium: had || accessRef.current.premium };
            const merged = sent.overrides && withKeptPaused(shown.current, sent.overrides, cleared.current, access);
            const back = merged && merged !== shown.current && owner.current === id ? merged : undefined;
            if (mine === seq.current) {
              cleared.current = [];
              await clearFilterOverrides(id);
              await clearPendingSync(id);
              // A Reset the account answered with paused values it kept: they stay on screen.
              if (reset && sent.overrides && Object.keys(sent.overrides).length > 0 && owner.current === id) {
                setOverrides(sent.overrides);
              } else if (back) setOverrides(back);
            } else {
              // A newer change is waiting: it builds on this stamp, and on the values that came back.
              await rebasePendingSync(id, sent.stamp);
              if (back) resend.current(back);
            }
          } catch (error) {
            if (isPremiumRequired(error)) await takeAccountCopy(id);
            // Otherwise it stays pending: pushed on the next load.
          }
        });
      })();
    },
    [send, takeAccountCopy, setOverrides],
  );

  const apply = useCallback(
    (next: FilterOverrides, removed: readonly string[] = []) => {
      setOverrides(next);
      seq.current += 1;
      cleared.current = accumulateClears(cleared.current, next, removed);
      if (owner.current) sync(owner.current, seq.current, false, next, cleared.current);
    },
    [sync, setOverrides],
  );
  useEffect(() => {
    resend.current = apply; // for an answer whose paused values a newer change lost
  }, [apply]);

  /** Back to no filters: no overrides left, on screen, on the account and on the device. */
  const reset = useCallback(() => {
    setOverrides({});
    seq.current += 1;
    cleared.current = [];
    if (owner.current) sync(owner.current, seq.current, true, {}, []);
  }, [sync, setOverrides]);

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
