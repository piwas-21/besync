/**
 * Pure helpers for premium entitlement maths (no I/O).
 *
 * Our DB is the source of truth: a user is premium when their tier is not FREE
 * and the subscription expiry is in the future. A paused (frozen) subscription
 * has no expiry, so it is never premium while frozen.
 */

export const DAY_MS = 24 * 60 * 60 * 1000;

/** Default cap on pauses (matches Subscription.maxFreezes default). */
export const DEFAULT_MAX_FREEZES = 5;

export function isPremiumNow(
  tier: string | null | undefined,
  expiresAt: Date | null | undefined,
  now: Date = new Date(),
): boolean {
  return !!tier && tier !== 'FREE' && !!expiresAt && expiresAt.getTime() > now.getTime();
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

/** Whole days left until `expiresAt`, rounded up (a started day counts), min 0. */
export function daysUntil(expiresAt: Date, now: Date = new Date()): number {
  return Math.max(0, Math.ceil((expiresAt.getTime() - now.getTime()) / DAY_MS));
}

/** Shape of a ledger row needed to measure what is left of a pass. */
export interface PassWindow {
  status: string;
  startDate: Date;
  endDate: Date;
  totalDays: number;
  frozenAt?: Date | null;
}

/**
 * Time left on a pass, in ms (never more than its length).
 *
 * Canonical layout: a user's live (ACTIVE / FROZEN) passes are laid back-to-back in purchase
 * order and re-laid after every grant, pause, resume, refund or move, so a pass's window
 * [startDate, endDate] is what is still left of it as of the last layout:
 * - ACTIVE: the part of the window after `now` (time consumes the earliest pass first)
 * - FROZEN: the whole window measured from frozenAt (time does not pass while paused)
 * - EXPIRED: the window length is the time banked when the pass was revoked by a transfer
 *   (0 for a pass that simply ran out); it is given back if the purchase is reclaimed
 * - REFUNDED: nothing
 */
export function passRemainingMs(pass: PassWindow, now: Date): number {
  const cap = pass.totalDays * DAY_MS;
  let ms: number;
  switch (pass.status) {
    case 'ACTIVE':
      ms = pass.endDate.getTime() - Math.max(pass.startDate.getTime(), now.getTime());
      break;
    case 'FROZEN':
      ms = pass.endDate.getTime() - Math.max(pass.startDate.getTime(), (pass.frozenAt ?? now).getTime());
      break;
    case 'EXPIRED':
      ms = pass.endDate.getTime() - pass.startDate.getTime();
      break;
    default:
      ms = 0;
  }
  return Math.min(Math.max(0, ms), cap);
}

/**
 * Pauses used / allowed for one user. `used` comes from the user's own pause log (see
 * EntitlementService.pauseCount), never from the passes they currently own, so moving a pass
 * between users cannot hand pauses to anyone.
 */
export function freezeAllowance(
  used: number,
  rows: ReadonlyArray<{ maxFreezes: number }>,
): { used: number; max: number; left: number } {
  const max = rows.reduce((m, r) => Math.max(m, r.maxFreezes), 0) || DEFAULT_MAX_FREEZES;
  return { used, max, left: Math.max(0, max - used) };
}

/** A purchased pass as far as the purchase-time maths is concerned. */
export interface PurchasedPass {
  purchasedAt: Date;
  fullMs: number;
}

/**
 * Time (ms) of `passes` that is still in the future at `now`, when they are laid back-to-back in
 * purchase order: each pass starts at its purchase time or when the previous one ends,
 * whichever is later. Passes that ran out long ago count for what they consumed.
 */
export function idealRemainingMs(passes: readonly PurchasedPass[], now: Date): number {
  const ordered = [...passes].sort((a, b) => a.purchasedAt.getTime() - b.purchasedAt.getTime());
  let cursor = Number.NEGATIVE_INFINITY;
  let remaining = 0;
  for (const pass of ordered) {
    const start = Math.max(pass.purchasedAt.getTime(), cursor);
    const end = start + pass.fullMs;
    remaining += Math.max(0, end - Math.max(start, now.getTime()));
    cursor = end;
  }
  return remaining;
}

/**
 * Time left (ms) of a purchase that is only now being recorded (late webhook, /sync restore).
 *
 * A pass covers [purchasedAt, purchasedAt + days] in the canonical back-to-back layout: the
 * user's passes, used-up ones included (`others` = every non-refunded pass the user has), are
 * replayed in purchase order. The pass grants what it adds to what the user has left, i.e. the
 * remaining time of the replay with it minus the replay without it:
 * - the only pass, bought 10 days ago: 20 of 30 days
 * - queued behind an earlier pass that was already used up: starts when that one ended
 * - bought before a pass that is running: goes first, and the running one keeps all its time
 * Never more than the pass length, 0 for a purchase older than its own length, and it changes by
 * at most one day per day as `now` moves (no cliff between restoring today and tomorrow).
 */
export function lateGrantRemainingMs(input: {
  purchasedAt: Date;
  fullMs: number;
  now: Date;
  others: readonly PurchasedPass[];
}): number {
  const { purchasedAt, fullMs, now, others } = input;
  const withPass = idealRemainingMs([...others, { purchasedAt, fullMs }], now);
  const without = idealRemainingMs(others, now);
  return Math.min(fullMs, Math.max(0, withPass - without));
}
