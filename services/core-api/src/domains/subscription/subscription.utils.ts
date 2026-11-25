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

/**
 * Milliseconds of a pass that have not been consumed yet at `reference`
 * (now, or the moment the subscription was paused), capped at the pass length.
 */
export function unconsumedMs(
  pass: { startDate: Date; endDate: Date; totalDays: number },
  reference: Date,
): number {
  const from = Math.max(pass.startDate.getTime(), reference.getTime());
  return Math.min(Math.max(0, pass.endDate.getTime() - from), pass.totalDays * DAY_MS);
}

/** Pauses used / allowed across all of a user's passes. */
export function freezeAllowance(
  rows: ReadonlyArray<{ freezeCount: number; maxFreezes: number }>,
): { used: number; max: number; left: number } {
  const used = rows.reduce((sum, r) => sum + r.freezeCount, 0);
  const max = rows.reduce((m, r) => Math.max(m, r.maxFreezes), 0) || DEFAULT_MAX_FREEZES;
  return { used, max, left: Math.max(0, max - used) };
}
