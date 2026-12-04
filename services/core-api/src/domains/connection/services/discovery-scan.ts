/**
 * Candidate scan shared by the Discover feed and the filter count (T-217).
 *
 * One place that turns resolved filters into Prisma batches plus the exact in-memory checks:
 * the viewer's own filters (strict ones exclude, soft ones only rank) and the MUTUAL check (the
 * viewer must meet each candidate's stored dealbreakers). Blocks, pauses and exclusions are in
 * the `where`, so the feed and the count can never disagree about who is eligible.
 *
 * @module Connection/Discovery
 */

import type { PrismaService } from '../../../common/prisma/prisma.service';
import type { GeoPoint } from '../../../common/geo/distance';
import { DISCOVERY_PROFILE_SELECT } from './discovery-profile';
import {
  buildFilterWhere,
  flexibleMisses,
  matchesPublicFilters,
  type FeedFilters,
  type FilterCandidate,
  type ResolvedFilters,
} from './discovery-filters';
import { meetsTheirDealbreakers } from './mutual-dealbreakers';
import { isPremiumNow } from '../../subscription/subscription.utils';

/** What the viewer's own row must carry so other people's dealbreakers can be checked. */
export const VIEWER_FILTER_SELECT = {
  dateOfBirth: true,
  latitude: true,
  longitude: true,
  heightCm: true,
  datingMode: true,
  languages: true,
  kidsWants: true,
  smoking: true,
  interests: true,
  educationLevel: true,
  exercise: true,
  drinking: true,
  kidsHas: true,
  lookingFor: true,
  starSign: true,
  cannabis: true,
  hiddenFields: true,
  photos: { select: { id: true, isPrimary: true, order: true, createdAt: true } },
  user: { select: { photoVerified: true, photoVerifiedPhotoId: true, soulIdVerified: true } },
} as const;

/** The feed row plus the candidate's stored settings (for the mutual check). */
export const SCAN_SELECT = {
  ...DISCOVERY_PROFILE_SELECT,
  user: {
    select: {
      ...DISCOVERY_PROFILE_SELECT.user.select,
      subscriptionExpires: true,
      discoveryFilters: { select: { filters: true, dealbreakers: true } },
    },
  },
} as const;

const NO_PROFILE = {} as FilterCandidate;

export interface ScanContext {
  prisma: Pick<PrismaService, 'profile'>;
  /** Self, blocked (both ways), reported and already liked today. */
  excludeIds: readonly string[];
  viewerPosition: GeoPoint | null | undefined;
  /** The viewer's own row, for the mutual check. Null (no profile): fails every dealbreaker of others. */
  viewer: FilterCandidate | null;
}

export interface ScanOptions {
  batchSize: number;
  maxBatches: number;
  /** Stop once this many full matches (no soft miss) are found. */
  stopAtFullMatches: number;
  /** Stop once this many candidates of any kind are kept (a count only needs the number). */
  stopAtMatches?: number;
  /** Ids already taken by an earlier pass. */
  skipIds?: ReadonlySet<string>;
}

export type ScannedRow = Awaited<ReturnType<typeof fetchBatch>>[number];
export interface ScanMatch {
  row: ScannedRow;
  misses: number;
}

function fetchBatch(
  ctx: ScanContext,
  resolved: ResolvedFilters,
  filters: FeedFilters,
  take: number,
  skip: number
) {
  const filterWhere = buildFilterWhere({ ...resolved, filters }, ctx.viewerPosition);
  return ctx.prisma.profile.findMany({
    where: {
      userId: { notIn: [...ctx.excludeIds] },
      user: {
        accountStatus: 'ACTIVE' as const,
        deletedAt: null,
        // T-075: paused profiles are hidden from new people
        profilePausedAt: null,
      },
      ...(filterWhere.length > 0 ? { AND: filterWhere } : {}),
    },
    select: SCAN_SELECT,
    take,
    skip,
    orderBy: [
      { karmaScore: 'desc' }, // Higher karma = more visibility
      { createdAt: 'desc' },
      { userId: 'asc' }, // Unique tie-breaker: skip-based batches stay stable
    ],
  });
}

/** Passes the viewer's strict filters, and the viewer meets the row owner's dealbreakers. */
function isStrictMatch(
  ctx: ScanContext,
  row: Awaited<ReturnType<typeof fetchBatch>>[number],
  filters: FeedFilters
): boolean {
  if (!matchesPublicFilters(row, filters, ctx.viewerPosition)) return false;
  // A viewer without a profile row answers nothing: they fail every dealbreaker of others
  const ownerPremium = isPremiumNow(row.user?.subscriptionTier, row.user?.subscriptionExpires);
  return meetsTheirDealbreakers(ctx.viewer ?? NO_PROFILE, row.user?.discoveryFilters, row, {
    ownerPremium,
  });
}

/**
 * Scan batches by karma until enough full matches are found. A candidate is kept when it passes
 * the strict filters and meets its own dealbreakers on the viewer; `misses` counts the soft
 * filters it fails (0 = full match).
 */
export async function scanCandidates(
  ctx: ScanContext,
  resolved: ResolvedFilters,
  filters: FeedFilters,
  options: ScanOptions
): Promise<ScanMatch[]> {
  const matched: ScanMatch[] = [];
  const seen = new Set<string>(options.skipIds ?? []);
  let fullMatches = 0;
  for (let batch = 0; batch < options.maxBatches; batch++) {
    const rows = await fetchBatch(
      ctx,
      resolved,
      filters,
      options.batchSize,
      batch * options.batchSize
    );
    for (const row of rows) {
      // A karma change between batches can still move a row into a later batch
      if (seen.has(row.userId)) continue;
      seen.add(row.userId);
      if (!isStrictMatch(ctx, row, filters)) continue;
      const misses = flexibleMisses(row, filters, ctx.viewerPosition);
      if (misses === 0) fullMatches++;
      matched.push({ row, misses });
    }
    if (
      fullMatches >= options.stopAtFullMatches ||
      matched.length >= (options.stopAtMatches ?? Infinity) ||
      rows.length < options.batchSize
    ) {
      break;
    }
  }
  return matched;
}
