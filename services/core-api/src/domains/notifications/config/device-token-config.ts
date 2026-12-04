/**
 * Device token retention.
 *
 * DEVICE_TOKEN_TTL_DAYS: a push token whose `lastSeenAt` (refreshed on every registration call)
 * is older than this is stale (app uninstalled, phone gone) and is removed by the cleanup job.
 *
 * @module Notifications/Config
 */

export const DEFAULT_DEVICE_TOKEN_TTL_DAYS = 30;
export const MAX_DEVICE_TOKEN_TTL_DAYS = 3650;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Whole days, 1 to 3650; unset or empty means 30. Anything else throws so a typo (0 would wipe
 * every token) fails at boot instead.
 */
export function resolveDeviceTokenTtlDays(raw: string | undefined | null): number {
  const text = (raw ?? '').trim();
  if (text === '') return DEFAULT_DEVICE_TOKEN_TTL_DAYS;
  const days = /^\d+$/.test(text) ? Number(text) : Number.NaN;
  if (!Number.isInteger(days) || days < 1 || days > MAX_DEVICE_TOKEN_TTL_DAYS) {
    throw new Error(
      `Invalid DEVICE_TOKEN_TTL_DAYS "${text}" (use a whole number of days from 1 to ${MAX_DEVICE_TOKEN_TTL_DAYS})`
    );
  }
  return days;
}

/** Tokens last seen before this instant are stale. */
export function deviceTokenCutoff(now: Date, ttlDays: number): Date {
  return new Date(now.getTime() - ttlDays * DAY_MS);
}
