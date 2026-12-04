/**
 * Account purge configuration.
 *
 * ACCOUNT_PURGE_AFTER_DAYS is the grace period between "delete my account" (soft delete,
 * reactivation still possible) and the irreversible hard delete by the purge job. It is also the
 * period promised to the user in the deletion response, so both read it from here.
 *
 * @module Identity/Config
 */

export const DEFAULT_ACCOUNT_PURGE_AFTER_DAYS = 30;
/** Upper bound; anything larger is almost certainly a typo (milliseconds, seconds...). */
export const MAX_ACCOUNT_PURGE_AFTER_DAYS = 3650;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Parse the grace period in whole days. Unset or empty means the default (30). Anything that is not
 * a whole number from 1 to 3650 throws, so a typo fails at boot instead of purging accounts early.
 */
export function resolvePurgeAfterDays(raw: string | number | undefined | null): number {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return DEFAULT_ACCOUNT_PURGE_AFTER_DAYS;
  }
  const text = String(raw).trim();
  const days = /^\d+$/.test(text) ? Number(text) : Number.NaN;
  if (!Number.isInteger(days) || days < 1 || days > MAX_ACCOUNT_PURGE_AFTER_DAYS) {
    throw new Error(
      `Invalid ACCOUNT_PURGE_AFTER_DAYS "${text}" (use a whole number of days from 1 to ${MAX_ACCOUNT_PURGE_AFTER_DAYS})`
    );
  }
  return days;
}

/** The instant a soft-deleted account becomes purgeable when it was deleted at `deletedAt`. */
export function purgeDueAt(deletedAt: Date, afterDays: number): Date {
  return new Date(deletedAt.getTime() + afterDays * DAY_MS);
}

/** Accounts soft-deleted at or before this instant are past the grace period. */
export function purgeCutoff(now: Date, afterDays: number): Date {
  return new Date(now.getTime() - afterDays * DAY_MS);
}
