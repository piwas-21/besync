/**
 * Approximate filter count (T-217): "Show N people".
 *
 * The count uses the same scan as the feed (blocks, pauses, exclusions, strict filters and other
 * people's dealbreakers), so it can never promise someone the feed would not show. It is rounded
 * up to a multiple of 5 and capped at 50 ("50+"), 0 to 4 are one bucket ("few") and the endpoint
 * is rate-limited, so changing one filter at a time cannot be used to learn about a single profile.
 *
 * When the count is low but not "few" (5 to 19), at most {@link MAX_ADVICE_COUNTS} extra counts
 * find the dealbreaker whose removal adds the most people ("Turning off Height adds about 120
 * people"). The advice is only given for a gain of 5 or more, and never when the base is under 5.
 *
 * @module Connection/Discovery
 */

import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { loadUserDayStart } from './daily-likes';
import { DiscoveryService, type PreparedScan } from './discovery.service';
import {
  canWiden,
  isKeyActive,
  resolveFeedFilters,
  widenFilters,
  type FeedFilters,
  type ResolvedFilters,
} from './discovery-filters';
import { scanCandidates, type ScanContext } from './discovery-scan';
import {
  FILTER_ANY,
  MAX_DEALBREAKERS,
  type DealbreakerKey,
  type DiscoveryFeedQuery,
} from '../dto/discovery-filters.dto';
import { inSequence } from '../../../common/async/in-sequence';

/** Counts are shown up to here ("50+"). */
export const COUNT_CAP = 50;
/** Counts are rounded up to a multiple of this. */
export const COUNT_STEP = 5;
/** Below this the advice is computed. */
export const LOW_COUNT = 20;
/** The advice counts look further than the shown one, to say "about 80". */
export const ADVICE_LIMIT = 100;
/** The advice scans are smaller than the main count: 3 batches of 50 candidates. */
const ADVICE_BATCH_SIZE = 50;
const ADVICE_MAX_BATCHES = 3;
/** Counts under this are one bucket, and advice needs at least this gain. */
export const FEW_COUNT = 5;
export const MAX_ADVICE_COUNTS = MAX_DEALBREAKERS;
const COUNT_BATCH_SIZE = 100;
const COUNT_MAX_BATCHES = 6;
/** The feed shows a page of this many; run-out only widens when fewer are found. */
const PAGE_SIZE = 10;

export interface FilterAdvice {
  /** The dealbreaker to turn off. */
  key: DealbreakerKey;
  /** Extra people, rounded ("about 120"). */
  adds: number;
  /** The real number is higher (the scan stopped at its limit). */
  atLeast: boolean;
}

export interface FilterCount {
  /** Rounded up to a multiple of 5, or {@link COUNT_CAP}. Null for "few" (0 to 4 people). */
  count: number | null;
  /** Fewer than {@link FEW_COUNT} people: one bucket, so 0 and 1 cannot be told apart. */
  few?: true;
  /** The real number is at least {@link COUNT_CAP}. */
  capped: boolean;
  advice?: FilterAdvice;
  /** Premium keys ignored from this count because the caller has no Premium (T-228). */
  paused?: string[];
}

/** 0 to 4 is one bucket ("few"); otherwise round up to a multiple of 5; from 50 on it is "50+". */
export function roundCount(n: number): { count: number | null; few?: true; capped: boolean } {
  if (n < FEW_COUNT) return { count: null, few: true, capped: false };
  const rounded = Math.ceil(n / COUNT_STEP) * COUNT_STEP;
  return rounded >= COUNT_CAP
    ? { count: COUNT_CAP, capped: true }
    : { count: rounded, capped: false };
}

/** Rounded gain for the advice line: to 5 below 20, to 10 above. */
export function roundAdds(n: number): number {
  if (n < LOW_COUNT) return Math.max(COUNT_STEP, Math.round(n / COUNT_STEP) * COUNT_STEP);
  return Math.round(n / 10) * 10;
}

type ScanSize = { batchSize: number; maxBatches: number };

const COUNT_SCAN: ScanSize = { batchSize: COUNT_BATCH_SIZE, maxBatches: COUNT_MAX_BATCHES };

@Injectable()
export class DiscoveryCountService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly discovery: DiscoveryService
  ) {}

  async count(userId: string, query: DiscoveryFeedQuery, isPremium: boolean): Promise<FilterCount> {
    const dayStart = await loadUserDayStart(this.prisma, userId);
    const prepared = await this.discovery.prepareScan(userId, query, dayStart, isPremium);
    const { ctx, resolved, query: answered, paused } = prepared;

    const base = await this.countEligible(ctx, resolved, resolved.filters, answered, COUNT_CAP);
    const shown: FilterCount = { ...roundCount(base), ...(paused.length > 0 ? { paused } : {}) };
    // Advice only for a low count that is not "few": it would pin down a tiny set of people
    if (base >= LOW_COUNT || base < FEW_COUNT) return shown;

    const advice = await this.adviceFor(prepared, base);
    return advice ? { ...shown, advice } : shown;
  }

  /**
   * Strict matches, up to `limit`. With run-out on and fewer than a page found, the widened set
   * (a superset) is what the feed would fill the page from.
   */
  private async countEligible(
    ctx: ScanContext,
    resolved: ResolvedFilters,
    filters: FeedFilters,
    query: DiscoveryFeedQuery,
    limit: number,
    scanSize: ScanSize = COUNT_SCAN
  ): Promise<number> {
    const options = {
      ...scanSize,
      stopAtFullMatches: Infinity,
      stopAtMatches: limit,
    };
    const strict = (await scanCandidates(ctx, resolved, filters, options)).length;
    if (query.runOut !== true || strict >= PAGE_SIZE || !canWiden(filters)) {
      return Math.min(strict, limit);
    }
    const widened = await scanCandidates(ctx, resolved, widenFilters(filters), options);
    return Math.min(Math.max(strict, widened.length), limit);
  }

  /** The dealbreaker whose removal adds the most people; at most MAX_ADVICE_COUNTS extra counts. */
  private async adviceFor(
    { ctx, resolved, query }: PreparedScan,
    base: number
  ): Promise<FilterAdvice | undefined> {
    const strictKeys = (query.dealbreakers ?? []).filter(
      (k): k is DealbreakerKey => k !== FILTER_ANY
    );
    if (strictKeys.length === 0) return undefined;
    const active = strictKeys
      .filter((key) => isKeyActive(resolved.filters, key))
      .slice(0, MAX_ADVICE_COUNTS);

    let best: FilterAdvice | undefined;
    let bestGain = 0;
    // One count at a time: each is a series of database scans
    await inSequence(active, async (key) => {
      const rest = strictKeys.filter((k) => k !== key);
      const without: DiscoveryFeedQuery = {
        ...query,
        dealbreakers: rest.length ? rest : [FILTER_ANY],
      };
      const r = resolveFeedFilters(without, ctx.viewerPosition);
      const n = await this.countEligible(ctx, r, r.filters, without, ADVICE_LIMIT, {
        batchSize: ADVICE_BATCH_SIZE,
        maxBatches: ADVICE_MAX_BATCHES,
      });
      const gain = n - base;
      if (gain >= FEW_COUNT && gain > bestGain) {
        bestGain = gain;
        best = { key, adds: roundAdds(gain), atLeast: n >= ADVICE_LIMIT };
      }
    });
    return best;
  }
}
