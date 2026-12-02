/**
 * One Discover feed page scan (T-118, T-208, T-217): the strict scan by karma, then the
 * "Show others if I run out" widening when the page is not full.
 *
 * @module Connection/Discovery
 */

import {
  FILTERED_FETCH_SIZE,
  MAX_FILTER_BATCHES,
  canWiden,
  needsInMemoryCheck,
  widenFilters,
  type FeedFilters,
  type ResolvedFilters,
} from './discovery-filters';
import { scanCandidates, type ScanContext, type ScanMatch } from './discovery-scan';

export const DISCOVERY_PAGE_SIZE = 10;

/** Widened people rank after every strict match. */
const WIDENED_MISS_PENALTY = 1000;

export interface FeedScanResult {
  matched: ScanMatch[];
  filters: FeedFilters;
}

/**
 * Strict filters (and other people's dealbreakers) need the in-memory check, so scan up to
 * MAX_FILTER_BATCHES batches by karma until a page is full: a tight filter does not give an
 * empty deck. Soft filters (T-208): candidates that miss one are kept but ranked after full
 * matches.
 *
 * With `runOut` (T-217), age and distance widen a little, never past a dealbreaker (only the
 * basics move). The widened people follow the strict ones.
 */
export async function scanFeedPage(
  ctx: ScanContext,
  resolved: ResolvedFilters,
  runOut: boolean
): Promise<FeedScanResult> {
  const filters = resolved.filters;
  const scanOptions = {
    // Without an in-memory filter only other people's dealbreakers can drop a row: stay small
    batchSize: needsInMemoryCheck(filters) ? FILTERED_FETCH_SIZE : DISCOVERY_PAGE_SIZE,
    maxBatches: MAX_FILTER_BATCHES,
    stopAtFullMatches: DISCOVERY_PAGE_SIZE,
  };
  const matched = await scanCandidates(ctx, resolved, filters, scanOptions);

  if (!runOut || matched.length >= DISCOVERY_PAGE_SIZE || !canWiden(filters)) {
    return { matched, filters };
  }
  const skipIds = new Set(matched.map((m) => m.row.userId));
  const extra = await scanCandidates(ctx, resolved, widenFilters(filters), {
    ...scanOptions,
    skipIds,
  });
  if (extra.length === 0) {
    return { matched, filters };
  }
  return {
    matched: [...matched, ...extra.map((m) => ({ ...m, misses: m.misses + WIDENED_MISS_PENALTY }))],
    filters: { ...filters, widened: true },
  };
}
