/** Per-user rate limits of the received-likes endpoints. */

import type { UserRateLimitOptions } from '../../safety/guards/user-throttler.guard';

/** Received-likes summary per user: 60 per minute (polled for the tab badge). */
export const LIKES_SUMMARY_RATE_LIMIT: UserRateLimitOptions = {
  name: 'likes-received-summary',
  limit: 60,
  ttl: 60 * 1000,
};

/** Received-likes list per user: 30 per minute. Own limit, not the profile-view one. */
export const LIKES_LIST_RATE_LIMIT: UserRateLimitOptions = {
  name: 'likes-received-list',
  limit: 30,
  ttl: 60 * 1000,
};

/** The one-at-a-time view per user: 60 per minute (one read per card, plus refreshes). */
export const LIKES_NEXT_RATE_LIMIT: UserRateLimitOptions = {
  name: 'likes-received-next',
  limit: 60,
  ttl: 60 * 1000,
};

/** Like-backs per user: 30 per minute. */
export const LIKES_LIKE_BACK_RATE_LIMIT: UserRateLimitOptions = {
  name: 'likes-received-like-back',
  limit: 30,
  ttl: 60 * 1000,
};

/** Dismissals per user: 60 per minute. */
export const LIKES_DISMISS_RATE_LIMIT: UserRateLimitOptions = {
  name: 'likes-received-dismiss',
  limit: 60,
  ttl: 60 * 1000,
};
