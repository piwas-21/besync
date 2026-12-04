/**
 * The pending activation marker kept in SecureStore (key per user id) by SubscriptionContext,
 * and the rules for giving it up. See SubscriptionContext for the full contract.
 * Storage failures are best effort: nothing here throws.
 */

import { storage } from '../utils/storage';
import type { SubscriptionStatus } from '../api/subscription';

/** A stored marker older than this is dropped instead of retried. */
const PENDING_MAX_AGE_MS = 48 * 60 * 60 * 1000;
/** A marker dated further ahead than this (clock moved back) is treated as expired. */
const CLOCK_SKEW_MS = 5 * 60 * 1000;
/** Counted (definite not-entitled, one per launch) rounds needed before giving up the marker... */
const GIVE_UP_ROUNDS = 2;
/** ...and the marker must be at least this old. */
const GIVE_UP_MIN_AGE_MS = 24 * 60 * 60 * 1000;
// SecureStore keys allow only [A-Za-z0-9._-].
const pendingKey = (userId: string) => `besync.premium-pending.${userId.replaceAll(/[^A-Za-z0-9._-]/g, '_')}`;

export interface PendingMarker {
  savedAt: number;
  /** Complete retry rounds that ended not entitled. */
  rounds: number;
}

/**
 * True when a frozen pass is longer than the one known before the purchase (remainingDays or
 * expiresAt grew), i.e. the purchase landed on it. No baseline means no proof: false.
 */
export const passGrew = (before: SubscriptionStatus | null, next: SubscriptionStatus): boolean => {
  if (!before) return false;
  if (next.remainingDays != null && before.remainingDays != null && next.remainingDays > before.remainingDays) return true;
  const a = before.expiresAt ? Date.parse(before.expiresAt) : Number.NaN;
  const b = next.expiresAt ? Date.parse(next.expiresAt) : Number.NaN;
  return Number.isFinite(a) && Number.isFinite(b) && b > a;
};

const warnStorage = (action: string) => {
  if (__DEV__) console.warn(`[subscription] could not ${action} the pending activation marker`);
};

export async function writeMarker(userId: string, marker: PendingMarker): Promise<void> {
  try {
    await storage.setItem(pendingKey(userId), JSON.stringify(marker));
  } catch {
    warnStorage('save');
  }
}

/** Remove the marker for a user (server confirmed an active pass, or give-up). Never throws. */
export async function clearPendingActivationMarker(userId: string): Promise<void> {
  try {
    await storage.deleteItem(pendingKey(userId));
  } catch {
    warnStorage('clear');
  }
}

function parseMarker(raw: string): PendingMarker | null {
  try {
    const parsed = JSON.parse(raw) as Partial<PendingMarker>;
    if (typeof parsed?.savedAt !== 'number' || !Number.isFinite(parsed.savedAt)) return null;
    const rounds = typeof parsed.rounds === 'number' && parsed.rounds >= 0 ? parsed.rounds : 0;
    return { savedAt: parsed.savedAt, rounds };
  } catch {
    return null;
  }
}

/** The fresh marker for this user, or null. Expired, future-dated or unreadable ones are dropped. */
export async function readPendingMarker(userId: string): Promise<PendingMarker | null> {
  try {
    const raw = await storage.getItem(pendingKey(userId));
    if (raw === null) return null;
    const marker = parseMarker(raw);
    const age = marker ? Date.now() - marker.savedAt : Infinity;
    if (marker && age <= PENDING_MAX_AGE_MS && age >= -CLOCK_SKEW_MS) {
      return marker;
    }
    await clearPendingActivationMarker(userId);
    return null;
  } catch {
    warnStorage('read');
    return null;
  }
}


/**
 * The marker after one counted "not entitled" round. A missing or unreadable marker starts
 * again from zero (never jumps to the threshold). `giveUp` is true with >= GIVE_UP_ROUNDS
 * counted rounds and a marker at least GIVE_UP_MIN_AGE_MS old.
 */
export function nextRound(
  marker: PendingMarker | null,
  now: number
): PendingMarker & { giveUp: boolean } {
  const savedAt = marker?.savedAt ?? now;
  const rounds = (marker?.rounds ?? 0) + 1;
  return { savedAt, rounds, giveUp: rounds >= GIVE_UP_ROUNDS && now - savedAt >= GIVE_UP_MIN_AGE_MS };
}
