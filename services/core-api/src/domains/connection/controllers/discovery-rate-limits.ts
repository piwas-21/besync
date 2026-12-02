/**
 * Per-user rate limits of the discovery endpoints.
 *
 * @module Connection/Discovery
 */

import type { UserRateLimitOptions } from '../../safety/guards/user-throttler.guard';

/** Passes per user: 60 per minute (a generous ceiling, not a pacing tool). */
export const PASS_RATE_LIMIT: UserRateLimitOptions = {
  name: 'discovery-pass',
  limit: 60,
  ttl: 60 * 1000,
};

/** Undos per user: 60 per minute. 404s (nothing to undo, no longer available) do not count. */
export const PASS_UNDO_RATE_LIMIT: UserRateLimitOptions = {
  name: 'discovery-pass-undo',
  limit: 60,
  ttl: 60 * 1000,
};

/**
 * Filter counts per user: 30 per minute; 400s do not count. With the rounding and the cap this
 * keeps the count from working as a probe.
 */
export const FILTER_COUNT_RATE_LIMIT: UserRateLimitOptions = {
  name: 'discovery-filter-count',
  limit: 30,
  ttl: 60 * 1000,
};

/** Saving filters per user: 30 per minute. */
export const FILTER_SETTINGS_RATE_LIMIT: UserRateLimitOptions = {
  name: 'discovery-filter-settings',
  limit: 30,
  ttl: 60 * 1000,
};
