/**
 * Types and constants of the discovery service. `discovery.service` re-exports them, so
 * importers keep their paths.
 *
 * @module Connection/Discovery
 */

import type { LikeTargetType } from '../dto/discovery.dto';
import type { DiscoveryFeedQuery } from '../dto/discovery-filters.dto';
import type { FeedFilters, ResolvedFilters } from './discovery-filters';
import type { OpeningContext } from './like-opening-context';
import type { DiscoveryProfile } from './discovery-profile';
import type { ScanContext } from './discovery-scan';

export const LIKE_TARGET_INVALID = 'LIKE_TARGET_INVALID';

/** Optional content of a like (T-070). All fields optional: no fields = whole-profile like. */
export interface LikeContent {
  targetType?: LikeTargetType;
  targetId?: string;
  note?: string;
  privateNote?: string;
}

/** `isResponse`: sent from the Likes tab as a reply; spends no daily pick (T-221). */
export interface LikeOptions {
  isResponse?: boolean;
}

export interface LikeResult {
  success: boolean;
  isMatch: boolean;
  matchId?: string;
  /** Present on a match when one of the two likes carried a note. Never the private note. */
  openingContext?: OpeningContext;
}

/** What a feed page or a count scans with (see `DiscoveryService.prepareScan`). */
export interface PreparedScan {
  ctx: ScanContext;
  resolved: ResolvedFilters;
  likedIds: string[];
  /** Today's picks (likes and Sync Signals): what the daily allowance counts. */
  pickedIds: string[];
  /** The query that was resolved: the request without filters on fields the viewer never answered. */
  query: DiscoveryFeedQuery;
  /** Premium keys ignored because the caller has no Premium (T-228). */
  paused: string[];
}

export interface DiscoveryResult {
  profiles: DiscoveryProfile[];
  remainingPicks: number;
  dailyLimit: number;
  /** The effective filters and where each came from (T-118). */
  filters: FeedFilters;
}
