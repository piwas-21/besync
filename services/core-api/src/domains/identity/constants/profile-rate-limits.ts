/**
 * Profile rate limits (T-114, T-126).
 *
 * @module Identity/Profile
 */

import type { UserRateLimitOptions } from '../../safety/guards/user-throttler.guard';

/**
 * Viewing other people's profiles, per user. Bounded on purpose: browsing needs a few hundred
 * views an hour (the received-likes list carries the liker details itself and has its own
 * limit), while probing a profile's position (T-114: the public distance depends on the
 * viewer's own stored position) needs many. Failed lookups (400/404) do not count.
 */
export const PROFILE_VIEW_RATE_LIMIT: UserRateLimitOptions = {
  name: 'profile-view',
  limit: 300,
  ttl: 10 * 60 * 1000,
};

/**
 * Changing your OWN position on PATCH /profiles/me (T-126). The other half of the distance
 * probing defence: moving your own point and reading `distanceKm` of a target trilaterates them
 * just like many views do. Only a change of the position on the ~1 km distance grid counts
 * (see common/geo/distance.ts); other edits and unchanged positions never do. Same shared,
 * Redis-backed sliding window as the user rate limits, so it holds across instances.
 */
export const PROFILE_LOCATION_RATE_LIMIT: UserRateLimitOptions = {
  name: 'profile-location',
  limit: 20,
  ttl: 24 * 60 * 60 * 1000,
};

/** Stable machine-readable code of the 429 when the position change limit is used up. */
export const LOCATION_RATE_LIMITED = 'LOCATION_RATE_LIMITED';
