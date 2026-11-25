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
 * Pauses used / allowed for one user. `used` is the user's own counter (User.premiumFreezeCount):
 * it never moves with a pass, so transferring a pass cannot hand pauses to anyone.
 */
export function freezeAllowance(
  used: number,
  rows: ReadonlyArray<{ maxFreezes: number }>,
): { used: number; max: number; left: number } {
  const max = rows.reduce((m, r) => Math.max(m, r.maxFreezes), 0) || DEFAULT_MAX_FREEZES;
  return { used, max, left: Math.max(0, max - used) };
}

/**
 * Time left (ms) of a purchase that is only now being recorded (late webhook, /sync restore).
 *
 * A pass covers [purchasedAt, purchasedAt + days], laid back-to-back with the user's other live
 * passes in purchase order, so only its not-yet-consumed part is granted:
 * - a live pass bought earlier is still running: this one is queued behind it, nothing consumed
 * - otherwise it runs from `purchasedAt`; time already covered by passes bought after it
 *   (they were what the user actually had meanwhile) is not counted against it
 * The result is 0 for a purchase older than its own length.
 */
export function lateGrantRemainingMs(input: {
  fullMs: number;
  purchasedAt: Date;
  now: Date;
  /** Remaining time of live passes bought before (or at) `purchasedAt`. */
  aheadRemainingMs: number;
  /** Time already consumed from live passes bought after `purchasedAt`. */
  consumedByLaterMs: number;
}): number {
  const { fullMs, purchasedAt, now, aheadRemainingMs, consumedByLaterMs } = input;
  if (aheadRemainingMs > 0) return fullMs;
  const elapsed = Math.max(0, now.getTime() - purchasedAt.getTime());
  const consumed = Math.max(0, elapsed - Math.min(Math.max(0, consumedByLaterMs), elapsed));
  return Math.min(fullMs, Math.max(0, fullMs - consumed));
}
