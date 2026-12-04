/**
 * Discover filters (T-118): resolve the query params, Prisma where, exact public checks.
 *
 * - The query is all there is: the Vault fallback is gone (T-222), its values were moved into the
 *   saved filter settings the app sends. `ANY` switches a filter off.
 * - Set filters are strict (unset candidate fields are excluded).
 * - Distance compares exactly the public snapped `distanceKm` (D4). The DB only gets a
 *   latitude/longitude bounding box with margin; the exact value is checked in memory.
 * - Religion and politics are not query filters and never appear here.
 * - T-219 hidden values: a key in the candidate's `hiddenFields`, or a PREFER_NOT_TO_SAY value, is
 *   UNSET for other people's filters and ranking. A strict filter on it excludes the candidate, a
 *   flexible filter counts a miss. A hidden
 *   field is never matched, whatever its value (no "use for matching" opt-in).
 * - T-208 flexible filters (`flexible` names the soft keys): a flexible filter never excludes. It
 *   stays out of the Prisma `where`, and candidates that miss it are ranked after those that
 *   match (stable, so the karma order is kept within each group).
 *
 * @module Connection/Discovery
 */

import {
  FILTER_MAX_AGE,
  FILTER_MAX_DISTANCE_KM,
  FILTER_MIN_AGE,
  FLEXIBLE_KEYS,
  DEALBREAKER_KEYS,
  type DiscoveryFeedQuery,
  type FlexibleKey,
} from '../dto/discovery-filters.dto';
import type { GeoPoint } from '../../../common/geo/distance';
import {
  LIST_KEYS,
  hasValidPosition,
  isDistanceApplied,
  isDistanceFilterOn,
  isKeyActive,
  isListFilter,
} from './discovery-filter-basics';
import type { FeedFilters, ResolvedFilters } from './discovery-filter-types';

export type {
  FeedFilters,
  FilterKey,
  FilterSource,
  ListKey,
  ResolvedFilters,
} from './discovery-filter-types';
export { LIST_COLUMNS, isKeyActive, isListFilter } from './discovery-filter-basics';
export {
  DISTANCE_BOX_MARGIN_KM,
  buildFilterWhere,
  distanceBoundingBox,
} from './discovery-filter-where';
export {
  flexibleMisses,
  isVerified,
  matchesPublicFilters,
  type FilterCandidate,
} from './discovery-filter-match';

/** Candidates fetched per page when filters are checked in memory (page is 10; bounded). */
export const FILTERED_FETCH_SIZE = 30;
const unique = (values: string[]) => Array.from(new Set(values));
/** At most this many batches of {@link FILTERED_FETCH_SIZE} are scanned to fill a page. */
export const MAX_FILTER_BATCHES = 3;

/** An inverted height range is ignored as a whole. */
function applyHeightRange(
  { minHeightCm, maxHeightCm }: DiscoveryFeedQuery,
  filters: FeedFilters,
  sources: FeedFilters['sources']
): void {
  if (minHeightCm !== undefined && maxHeightCm !== undefined && minHeightCm > maxHeightCm) return;
  if (minHeightCm !== undefined) {
    filters.minHeightCm = minHeightCm;
    sources.minHeightCm = 'query';
  }
  if (maxHeightCm !== undefined) {
    filters.maxHeightCm = maxHeightCm;
    sources.maxHeightCm = 'query';
  }
}

/** Resolve the query into the effective filters (the Vault fallback is gone, T-222). */
export function resolveFeedFilters(
  query: DiscoveryFeedQuery,
  viewerPosition: GeoPoint | null | undefined
): ResolvedFilters {
  const sources: FeedFilters['sources'] = {};
  const filters: FeedFilters = { sources };

  const { minAge, maxAge } = query;
  if (minAge !== undefined) sources.minAge = 'query';
  if (maxAge !== undefined) sources.maxAge = 'query';
  if (minAge !== undefined) filters.minAge = minAge;
  if (maxAge !== undefined) filters.maxAge = maxAge;

  if (query.maxDistanceKm !== undefined) {
    filters.maxDistanceKm = query.maxDistanceKm;
    sources.maxDistanceKm = 'query';
  }

  for (const key of LIST_KEYS) {
    const given = query[key];
    if (isListFilter(given)) {
      filters[key] = unique(given);
      sources[key] = 'query';
    }
  }

  applyHeightRange(query, filters, sources);
  if (query.verifiedOnly === true) {
    filters.verifiedOnly = true;
    sources.verifiedOnly = 'query';
  }

  if (isDistanceFilterOn(filters) && !hasValidPosition(viewerPosition)) {
    filters.distanceUnavailable = true;
  }
  const flexible = activeFlexibleKeys(requestedSoftKeys(query), filters);
  if (flexible.length > 0) filters.flexible = flexible;
  const strict = DEALBREAKER_KEYS.filter((k) => isKeyActive(filters, k) && !flexible.includes(k));
  // Echoed only for a request that names its dealbreakers
  if (query.dealbreakers !== undefined && strict.length > 0) filters.dealbreakers = strict;
  return { filters };
}

/**
 * The soft keys the request asks for: an explicit `flexible` wins; otherwise, when `dealbreakers`
 * is given (T-217), every preference that is not a dealbreaker. No `dealbreakers` = all strict.
 */
function requestedSoftKeys(query: DiscoveryFeedQuery): string[] | undefined {
  if (query.flexible !== undefined) return query.flexible;
  if (query.dealbreakers === undefined) return undefined;
  const strict = new Set(isListFilter(query.dealbreakers) ? query.dealbreakers : []);
  return DEALBREAKER_KEYS.filter((k) => !strict.has(k));
}

/** The requested flexible keys that have an active filter, in the canonical order. */
function activeFlexibleKeys(requested: string[] | undefined, f: FeedFilters): FlexibleKey[] {
  if (!isListFilter(requested)) return [];
  const asked = new Set(requested);
  return FLEXIBLE_KEYS.filter((key) => asked.has(key) && isKeyActive(f, key));
}

/** True when the page needs the in-memory exact check (and so an over-fetch). */
export function needsInMemoryCheck(f: FeedFilters): boolean {
  return (
    isDistanceApplied(f) ||
    f.minAge !== undefined ||
    f.maxAge !== undefined ||
    f.verifiedOnly === true ||
    (f.flexible?.length ?? 0) > 0
  );
}

/** "Show others if I run out" (T-217): age widens by up to this many years each way. */
export const RUN_OUT_AGE_YEARS = 3;
/** ...and distance by up to this share (25 %), never past the "no limit" value. */
export const RUN_OUT_DISTANCE_FACTOR = 1.25;

/**
 * The same filters with the basics widened a little (a new object). Preferences, strict or soft,
 * are untouched, so a dealbreaker is never relaxed.
 */
export function widenFilters(filters: FeedFilters): FeedFilters {
  const widened: FeedFilters = { ...filters, widened: true };
  if (filters.minAge !== undefined) {
    widened.minAge = Math.max(FILTER_MIN_AGE, filters.minAge - RUN_OUT_AGE_YEARS);
  }
  if (filters.maxAge !== undefined) {
    widened.maxAge = Math.min(FILTER_MAX_AGE, filters.maxAge + RUN_OUT_AGE_YEARS);
  }
  if (isDistanceFilterOn(filters)) {
    widened.maxDistanceKm = Math.min(
      FILTER_MAX_DISTANCE_KM,
      Math.ceil((filters.maxDistanceKm as number) * RUN_OUT_DISTANCE_FACTOR)
    );
  }
  return widened;
}

/** True when widening would change anything (a bound that can still move). */
export function canWiden(filters: FeedFilters): boolean {
  const w = widenFilters(filters);
  return (
    w.minAge !== filters.minAge ||
    w.maxAge !== filters.maxAge ||
    (isDistanceApplied(filters) && w.maxDistanceKm !== filters.maxDistanceKm)
  );
}
