/**
 * Discovery Service
 *
 * Returns potential matches based on user preferences, location,
 * and the Anti-Dopamine Protocol (DailyPicks limited model).
 *
 * BeSync Differentiators:
 * - Limited daily picks (anti-dopamine, not infinite swipe)
 * - Karma-weighted scoring (higher karma = more visibility)
 * - Discover filters (T-118): query params (the Vault fallback moved into saved settings, T-222)
 *   (age, intentions, smoking) for filters not given; see discovery-filters.ts
 * - Block/report exclusions built-in
 *
 * Quality Gate: 5/5 competitors have discovery. BeSync's limit model
 * is closest to Hinge (8-10 likes/day free).
 *
 * @module Connection/Discovery
 */

import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { LIKES_LIST_LIMIT } from '../connection.constants';
import {
  DEFAULT_DAILY_PICKS,
  PREMIUM_DAILY_PICKS,
  dailyLikeLimit,
  loadUserDayStart,
  remainingPicks as picksLeft,
  todaysLikedUserIds,
  todaysPickedUserIds,
} from './daily-likes';
import { NotificationsService } from '../../notifications/services/notifications.service';
import { toDiscoveryProfile } from './discovery-profile';
import { VaultMigrationService } from './vault-migration.service';
import { PassUndoService } from './pass-undo.service';
import type { DiscoveryFeedQuery } from '../dto/discovery-filters.dto';
import { resolveFeedFilters } from './discovery-filters';
import { DISCOVERY_PAGE_SIZE, scanFeedPage } from './discovery-feed-scan';
import { stripUnanswered } from './viewer-answers';
import { gateQuery } from '../config/filter-tiers';
import { VIEWER_FILTER_SELECT } from './discovery-scan';
import { completeMutualLike } from './discovery-like-match';
import { assertSenderNotPaused, hasBlockBetween, resolveLikeTarget } from './discovery-like-target';
import { writeLike } from './discovery-like-write';
import { findSentLikes } from './discovery-sent-likes';
import {
  LIKE_TARGET_INVALID,
  type DiscoveryResult,
  type LikeContent,
  type LikeOptions,
  type LikeResult,
  type PreparedScan,
} from './discovery-service-types';

export type { DiscoveryProfile } from './discovery-profile';
export { LIKE_TARGET_INVALID, DEFAULT_DAILY_PICKS, PREMIUM_DAILY_PICKS };
export type { DiscoveryResult, LikeContent, LikeOptions, LikeResult, PreparedScan };

@Injectable()
export class DiscoveryService {
  private readonly logger = new Logger(DiscoveryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly passUndo: PassUndoService,
    private readonly vaultMigration: VaultMigrationService
  ) {}

  /**
   * Get discovery feed for a user.
   * Excludes: self, already liked, blocked, reported users.
   * Respects daily pick limits (anti-dopamine).
   */
  async getDiscoveryFeed(
    userId: string,
    isPremium: boolean = false,
    query: DiscoveryFeedQuery = {}
  ): Promise<DiscoveryResult> {
    const dailyLimit = dailyLikeLimit(isPremium);

    // "Today" is the user's own day (their timezone, else UTC): the same day the like check uses
    const dayStart = await loadUserDayStart(this.prisma, userId);

    const { ctx, resolved, pickedIds, paused } = await this.prepareScan(
      userId,
      query,
      dayStart,
      isPremium
    );

    const { matched, filters } = await scanFeedPage(ctx, resolved, query.runOut === true);
    // Array.prototype.sort is stable: the karma order holds within each group
    const discoveryProfiles = [...matched]
      .sort((x, y) => x.misses - y.misses)
      .slice(0, DISCOVERY_PAGE_SIZE)
      .map((m) => toDiscoveryProfile(m.row, ctx.viewerPosition));

    const remainingPicks = picksLeft(dailyLimit, pickedIds.length);

    this.logger.log(
      `Discovery feed for ${userId}: ${discoveryProfiles.length} profiles, ${remainingPicks}/${dailyLimit} picks remaining`
    );

    return {
      profiles: discoveryProfiles,
      remainingPicks,
      dailyLimit,
      filters: paused.length > 0 ? { ...filters, paused } : filters,
    };
  }

  /**
   * Everything a feed page or a filter count needs: the exclusions (self, blocked both ways,
   * reported, already liked today), the viewer's own row (for other people's dealbreakers) and the
   * resolved filters. Pauses and inactive accounts are in the candidate `where` of the scan.
   */
  async prepareScan(
    userId: string,
    rawQuery: DiscoveryFeedQuery,
    dayStart: Date,
    isPremium: boolean
  ): Promise<PreparedScan> {
    // T-228: a caller without Premium never filters on a Premium key, whatever the query says
    const { query, paused } = gateQuery(rawQuery, isPremium);
    // Cheap once done; an offline filter read can no longer leave the feed without Vault values
    await this.vaultMigration.ensureMigrated(userId);
    const [blockedIds, reportedIds, likedIds, pickedIds, viewer] = await Promise.all([
      this.getBlockedUserIds(userId),
      this.getReportedUserIds(userId),
      todaysLikedUserIds(this.prisma, userId, dayStart),
      todaysPickedUserIds(this.prisma, userId, dayStart),
      this.prisma.profile.findUnique({ where: { userId }, select: VIEWER_FILTER_SELECT }),
    ]);
    // Fairness: filters on fields the viewer never answered are ignored (T-217)
    const answered = stripUnanswered(query, viewer);
    const resolved = resolveFeedFilters(answered, viewer);
    const excludeIds = Array.from(new Set([userId, ...blockedIds, ...reportedIds, ...likedIds]));
    return {
      ctx: { prisma: this.prisma, excludeIds, viewerPosition: viewer, viewer },
      resolved,
      likedIds,
      pickedIds,
      query: answered,
      paused,
    };
  }

  /**
   * Like a profile (creates a Like, checks for mutual match)
   */
  async likeProfile(
    rawFromUserId: string,
    rawToUserId: string,
    content: LikeContent = {},
    isPremium: boolean = false,
    options: LikeOptions = {}
  ): Promise<LikeResult> {
    // UUIDs are case-insensitive in Postgres: "ABC-..." and "abc-..." are the same
    // user. Compare and key everything on the lowercase form so the self check (and
    // the ordered match ids below) cannot be dodged with an uppercase id.
    const fromUserId = rawFromUserId.toLowerCase();
    const toUserId = rawToUserId.toLowerCase();

    if (fromUserId === toUserId) {
      throw new BadRequestException('You cannot like yourself');
    }

    // T-075: a paused user browses but must resume before liking anyone new.
    const sender = await assertSenderNotPaused(this.prisma, fromUserId);

    // Check if the target user exists
    const targetUser = await this.prisma.user.findUnique({
      where: { id: toUserId },
    });

    // Inactive accounts and blocked pairs (either direction) look the same as a
    // missing user, so a like can never reveal a block or recreate a match.
    if (
      !targetUser ||
      targetUser.accountStatus !== 'ACTIVE' ||
      targetUser.deletedAt ||
      targetUser.profilePausedAt
    ) {
      throw new NotFoundException('User not found');
    }

    // Belt and braces: the row we actually found must not be the liker either.
    if (targetUser.id.toLowerCase() === fromUserId) {
      throw new BadRequestException('You cannot like yourself');
    }

    if (await hasBlockBetween(this.prisma, fromUserId, toUserId)) {
      throw new NotFoundException('User not found');
    }

    const target = await resolveLikeTarget(this.prisma, toUserId, content);

    // Daily allowance (T-197): see writeLike
    const ownLike = await writeLike(this.prisma, {
      fromUserId,
      toUserId,
      content,
      target,
      timezone: sender.timezone,
      isPremium,
      options,
    });

    // Like/block race (T-191): a block may have committed between the check above and
    // the upsert. Re-check and drop the like we just wrote. Blocks do not delete likes,
    // so a block committing after this re-check leaves a like that predates the block,
    // the same state as any pre-block like (accepted in T-119). Matches are guarded
    // separately by the in-transaction block check in completeMutualLike.
    if (await hasBlockBetween(this.prisma, fromUserId, toUserId)) {
      // deleteMany: a concurrent request may already have removed the row (no P2025 500)
      await this.prisma.like.deleteMany({ where: { id: ownLike.id } });
      throw new NotFoundException('User not found');
    }

    // A like ends the undoable pass: undo never reverses a like or a match (T-120)
    await this.passUndo.clear(fromUserId);

    // Check for mutual like (match!)
    const mutualLike = await this.prisma.like.findUnique({
      where: {
        fromUserId_toUserId: {
          fromUserId: toUserId,
          toUserId: fromUserId,
        },
      },
    });

    if (mutualLike && mutualLike.expiresAt > new Date()) {
      const deps = { prisma: this.prisma, notifications: this.notifications, logger: this.logger };
      return completeMutualLike(deps, fromUserId, toUserId, ownLike, mutualLike);
    }

    return { success: true, isMatch: false };
  }

  /**
   * The user's own live likes, including the private note only the liker may read.
   */
  async getSentLikes(userId: string) {
    const blockedIds = await this.getBlockedUserIds(userId);
    const likes = await findSentLikes(this.prisma, userId, blockedIds);
    this.warnIfCapped('getSentLikes', likes.length);
    return { likes };
  }

  /** List cut at the cap; no paging yet. No user id in the log. */
  private warnIfCapped(method: string, count: number): void {
    if (count >= LIKES_LIST_LIMIT) {
      this.logger.warn(`${method} hit its limit (${LIKES_LIST_LIMIT}); the list may be truncated`);
    }
  }

  /**
   * Pass on a profile (skip without liking). A pass is not stored as an exclusion (anti-dopamine:
   * users can reconsider); only the latest one is kept as the single undoable step (T-120).
   */
  async passProfile(fromUserId: string, toUserId: string): Promise<{ success: boolean }> {
    if (fromUserId.toLowerCase() === toUserId.toLowerCase()) {
      throw new BadRequestException('You cannot pass on yourself');
    }
    await this.passUndo.record(fromUserId, toUserId);
    this.logger.log(`User ${fromUserId} passed on ${toUserId}`);
    return { success: true };
  }

  // --- Private helpers ---

  private async getBlockedUserIds(userId: string): Promise<string[]> {
    const blocks = await this.prisma.block.findMany({
      where: {
        OR: [{ blockerUserId: userId }, { blockedUserId: userId }],
      },
      select: { blockerUserId: true, blockedUserId: true },
    });

    return blocks.map((b) => (b.blockerUserId === userId ? b.blockedUserId : b.blockerUserId));
  }

  private async getReportedUserIds(userId: string): Promise<string[]> {
    const reports = await this.prisma.report.findMany({
      where: { reporterId: userId },
      select: { reportedId: true },
    });
    return reports.map((r) => r.reportedId);
  }
}
