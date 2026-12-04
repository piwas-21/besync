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

export async function runActivationRound({
  sync,
  read,
  confirms,
  sleep = wait,
}: ActivationRound): Promise<ActivationOutcome> {
  let definiteNo = false;
  for (let attempt = 0; attempt < SYNC_ATTEMPTS; attempt += 1) {
    try {
      const next = await sync();
      // A paused pass only settles the marker when it grew since before the purchase.
      if (confirms(next)) return 'confirmed';
      // Only a server answer without any pass is definite (a paused pass is not "no").
      if (next && !next.isFrozen) definiteNo = true;
    } catch {
      // fall through to backoff
    }
    if (attempt < SYNC_ATTEMPTS - 1) await sleep(BACKOFF_BASE_MS * 2 ** attempt);
  }
  // Last resort: a plain read in case the sync endpoint itself is failing.
  const latest = await read();
  if (confirms(latest)) return 'confirmed';
  return definiteNo ? 'definiteNo' : 'unknown';
}
