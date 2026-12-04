/**
 * One retry round of a pending Premium activation, used by SubscriptionContext.retryActivation:
 * sync with the server (with backoff), then one plain read as a last resort.
 */

import type { SubscriptionStatus } from '../api/subscription';

const SYNC_ATTEMPTS = 3;
const BACKOFF_BASE_MS = 1000;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * confirmed: the server confirms the pass. definiteNo: not confirmed, and at least one sync
 * answered without any pass (errors, timeouts and a paused pass never count as "no").
 * unknown: not confirmed, and no definite answer.
 */
export type ActivationOutcome = 'confirmed' | 'definiteNo' | 'unknown';

export interface ActivationRound {
  /** Asks the server to re-check with the store; may throw. */
  sync: () => Promise<SubscriptionStatus | undefined>;
  /** Plain status read; never throws. */
  read: () => Promise<SubscriptionStatus | undefined>;
  /** The server confirms a pass: active, or paused and longer than before the purchase. */
  confirms: (next: SubscriptionStatus | undefined) => boolean;
  sleep?: (ms: number) => Promise<void>;
}

type SyncAttempt = 'confirmed' | 'definiteNo' | 'open';

/** One sync call: confirmed, a definite "no pass", or still open (error, or a paused pass). */
async function syncOnce(
  sync: ActivationRound['sync'],
  confirms: ActivationRound['confirms']
): Promise<SyncAttempt> {
  try {
    const next = await sync();
    // A paused pass only settles the marker when it grew since before the purchase.
    if (confirms(next)) return 'confirmed';
    // Only a server answer without any pass is definite (a paused pass is not "no").
    return next && !next.isFrozen ? 'definiteNo' : 'open';
  } catch {
    return 'open';
  }
}

export async function runActivationRound({
  sync,
  read,
  confirms,
  sleep = wait,
}: ActivationRound): Promise<ActivationOutcome> {
  let definiteNo = false;
  // Retry until the server confirms: each attempt waits for the previous answer and backs off
  // (1s, 2s) before the next one, and the loop ends as soon as one confirms.
  for (let attempt = 0; attempt < SYNC_ATTEMPTS; attempt += 1) {
    if (attempt > 0) await sleep(BACKOFF_BASE_MS * 2 ** (attempt - 1));
    const result = await syncOnce(sync, confirms);
    if (result === 'confirmed') return 'confirmed';
    if (result === 'definiteNo') definiteNo = true;
  }
  // Last resort: a plain read in case the sync endpoint itself is failing.
  const latest = await read();
  if (confirms(latest)) return 'confirmed';
  return definiteNo ? 'definiteNo' : 'unknown';
}
