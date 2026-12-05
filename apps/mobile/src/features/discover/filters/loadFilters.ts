import type { MutableRefObject } from 'react';
import { discoveryApi, type FilterAccess, type SavedFilterSettings } from '../../../api/discover';
import { clearPendingSync, loadPendingSync } from './pendingSync';
import { isPremiumRequired } from './premiumAccess';
import { pushPendingOnLoad } from './replayPending';
import { settingsToOverrides } from './savedSettings';
import { clearFilterOverrides, loadFilterOverrides } from './storage';
import type { FilterOverrides } from './types';

/** What the first load of a user's filters shares with the hook that owns it. */
export interface LoadContext {
  userId: string;
  /** The account's `updatedAt` as last read or confirmed; undefined while it is not known. */
  stamp: MutableRefObject<string | null | undefined>;
  /** Paused Premium keys removed since the account last confirmed a save. */
  cleared: MutableRefObject<string[]>;
  /** Takes the Premium answer of a server response; returns what stands now. */
  adopt: (saved: SavedFilterSettings | undefined) => FilterAccess;
  /** The one-time "we moved your Vault preferences" notice is waiting. */
  onMovedNotice: (waiting: boolean) => void;
}

/** The device copy and its pending mark are done with: the account has them or refused them. */
async function settle(userId: string): Promise<void> {
  await clearFilterOverrides(userId);
  await clearPendingSync(userId);
}

/** Re-reads the account (after a 403) and adopts it: its values, its stamp and its Premium answer. */
async function readAccount({ stamp, adopt }: LoadContext): Promise<FilterOverrides> {
  try {
    const saved = await discoveryApi.getFilterSettings();
    stamp.current = saved.updatedAt;
    adopt(saved);
    return settingsToOverrides(saved);
  } catch {
    return {};
  }
}

/**
 * Reads the account once and returns the filters to show. A pending change (or Reset) the account
 * never confirmed is pushed first, while the account still has the stamp it was made on; a Reset is
 * reconciled with the account's answer. Offline, what was last chosen here stands in and stays
 * marked for the next load.
 */
export async function loadFilters(ctx: LoadContext): Promise<FilterOverrides> {
  const { userId, stamp, cleared, adopt } = ctx;
  const device = await loadFilterOverrides(userId);
  const pending = await loadPendingSync(userId);
  try {
    const saved = await discoveryApi.getFilterSettings();
    stamp.current = saved.updatedAt;
    const known = adopt(saved);
    ctx.onMovedNotice(saved.migratedFromVault === true);
    const pushed = await pushPendingOnLoad(device, pending, saved, known);
    if (pushed) {
      stamp.current = pushed.stamp;
      adopt(pushed.answer);
    }
    await settle(userId);
    return pushed ? pushed.overrides : settingsToOverrides(saved);
  } catch (error) {
    if (isPremiumRequired(error)) {
      // The account refused what the device had: take the account's copy, never retry.
      await settle(userId);
      return readAccount(ctx);
    }
    stamp.current = pending?.base;
    cleared.current = pending?.clear ?? [];
    return pending?.reset ? {} : device;
  }
}
