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

import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PROFILE_PAUSED } from '../../identity/dto/profile-pause.dto';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { LIKES_LIST_LIMIT } from '../connection.constants';
import {
  DEFAULT_DAILY_PICKS,
  PREMIUM_DAILY_PICKS,
  assertWithinDailyLikes,
  dailyLikeLimit,
  loadUserDayStart,
  lockUserLikes,
  remainingPicks as picksLeft,
  todaysLikedUserIds,
  todaysPickedUserIds,
} from './daily-likes';
import { startOfUserDay } from '../../../common/time/user-day';
import type { LikeTargetType } from '../dto/discovery.dto';
import {
  attachOpeningItems,
  pickOpeningContext,
  type OpeningContext,
} from './like-opening-context';
import { NotificationsService } from '../../notifications/services/notifications.service';
import { toDiscoveryProfile, type DiscoveryProfile } from './discovery-profile';
import { VaultMigrationService } from './vault-migration.service';
import { PassUndoService } from './pass-undo.service';
import type { DiscoveryFeedQuery } from '../dto/discovery-filters.dto';
import {
  FILTERED_FETCH_SIZE,
  MAX_FILTER_BATCHES,
  canWiden,
  needsInMemoryCheck,
  resolveFeedFilters,
  widenFilters,
  type FeedFilters,
  type ResolvedFilters,
} from './discovery-filters';
import { stripUnanswered } from './viewer-answers';
import { gateQuery } from '../config/filter-tiers';
import { VIEWER_FILTER_SELECT, scanCandidates, type ScanContext } from './discovery-scan';

export type { DiscoveryProfile } from './discovery-profile';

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

/** What a feed page or a count scans with (see {@link DiscoveryService.prepareScan}). */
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

export { DEFAULT_DAILY_PICKS, PREMIUM_DAILY_PICKS };
const DISCOVERY_PAGE_SIZE = 10;

export interface DiscoveryResult {
  profiles: DiscoveryProfile[];
  remainingPicks: number;
  dailyLimit: number;
  /** The effective filters and where each came from (T-118). */
  filters: FeedFilters;
}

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

    // Strict filters (and other people's dealbreakers) need the in-memory check, so scan up to
    // MAX_FILTER_BATCHES batches by karma until a page is full: a tight filter does not give an
    // empty deck. Soft filters (T-208): candidates that miss one are kept but ranked after full
    // matches.
    const scanOptions = {
      // Without an in-memory filter only other people's dealbreakers can drop a row: stay small
      batchSize: needsInMemoryCheck(resolved.filters) ? FILTERED_FETCH_SIZE : DISCOVERY_PAGE_SIZE,
      maxBatches: MAX_FILTER_BATCHES,
      stopAtFullMatches: DISCOVERY_PAGE_SIZE,
    };
    let filters = resolved.filters;
    let matched = await scanCandidates(ctx, resolved, filters, scanOptions);

    // "Show others if I run out" (T-217): widen age and distance a little, never past a
    // dealbreaker (only the basics move). The widened people follow the strict ones.
    if (query.runOut === true && matched.length < DISCOVERY_PAGE_SIZE && canWiden(filters)) {
      const widenedFilters = widenFilters(filters);
      const skipIds = new Set(matched.map((m) => m.row.userId));
      const extra = await scanCandidates(ctx, resolved, widenedFilters, {
        ...scanOptions,
        skipIds,
      });
      if (extra.length > 0) {
        matched = [...matched, ...extra.map((m) => ({ ...m, misses: m.misses + 1000 }))];
        filters = { ...filters, widened: true };
      }
    }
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
    const sender = await this.assertSenderNotPaused(fromUserId);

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

    const block = await this.prisma.block.findFirst({
      where: {
        OR: [
          { blockerUserId: fromUserId, blockedUserId: toUserId },
          { blockerUserId: toUserId, blockedUserId: fromUserId },
        ],
      },
      select: { id: true },
    });
    if (block) {
      throw new NotFoundException('User not found');
    }

    const target = await this.resolveLikeTarget(toUserId, content);

    // Create the like with 72h expiry (Feature 9)
    const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);

    // A repeated like is a fresh like: all content fields are overwritten (null when absent)
    // and createdAt restarts, so an old target or note never resurfaces.
    const now = new Date();
    const dayStart = startOfUserDay(now, sender.timezone);
    const dailyLimit = dailyLikeLimit(isPremium);
    const contentFields = {
      targetType: target?.type ?? null,
      targetId: target?.id ?? null,
      note: content.note ?? null,
      privateNote: content.privateNote ?? null,
      createdAt: now,
    };

    // Daily allowance (T-197): the count and the write share one transaction under a per-user
    // advisory lock, so parallel likes queue up and cannot slip past the limit. A refusal
    // throws before the upsert: nothing is written or refreshed. `isPremium` is the server's
    // own subscription check (JWT strategy), never a request field.
    const ownLike = await this.prisma.$transaction(async (tx) => {
      await lockUserLikes(tx, fromUserId);
      // A reply spends no pick only while the like it answers is still live; checked here,
      // in the same transaction as the write, so an expired like never leaves a free pick.
      const isResponse =
        options.isResponse === true &&
        (await tx.like.findFirst({
          where: {
            fromUserId: toUserId,
            toUserId: fromUserId,
            dismissedAt: null,
            expiresAt: { gt: new Date() },
          },
          select: { id: true },
        })) !== null;
      const likedToday = await todaysPickedUserIds(tx, fromUserId, dayStart);
      if (!isResponse) assertWithinDailyLikes(likedToday, toUserId, dailyLimit);

      return tx.like.upsert({
        where: {
          fromUserId_toUserId: {
            fromUserId,
            toUserId,
          },
        },
        // dismissedAt: null - a fresh like from the same sender is a new like (T-119)
        update: { expiresAt, dismissedAt: null, ...contentFields, isResponse },
        create: {
          fromUserId,
          toUserId,
          expiresAt,
          ...contentFields,
          isResponse,
        },
      });
    });

    // Like/block race (T-191): a block may have committed between the check above and
    // the upsert. Re-check and drop the like we just wrote. Blocks do not delete likes,
    // so a block committing after this re-check leaves a like that predates the block,
    // the same state as any pre-block like (accepted in T-119). Matches are guarded
    // separately by the in-transaction block check below.
    const blockAfterUpsert = await this.prisma.block.findFirst({
      where: {
        OR: [
          { blockerUserId: fromUserId, blockedUserId: toUserId },
          { blockerUserId: toUserId, blockedUserId: fromUserId },
        ],
      },
      select: { id: true },
    });
    if (blockAfterUpsert) {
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

    const mutualLikeActive = !!mutualLike && mutualLike.expiresAt > new Date();

    if (mutualLikeActive) {
      // Create match with ordered user IDs
      const sorted = [fromUserId, toUserId].sort();
      const user1Id = sorted[0]!;
      const user2Id = sorted[1]!;

      // The block check above ran before this point, so a block filed in the
      // meantime could otherwise leave an ACTIVE match for a blocked pair.
      // Re-check the block in the transaction BEFORE the upsert: a blocked pair gets
      // no new match row at all (T-119: a silent BLOCKED row would hide the other
      // person's like from the received-likes count, which tells a free user who liked
      // them). An existing ACTIVE match is turned BLOCKED. (Chat refuses blocked pairs
      // anyway, so a block landing after the check cannot be exploited.)
      const outcome = await this.prisma.$transaction(async (tx) => {
        // Only a brand-new match is announced; a repeated like on an existing
        // match must not push again.
        const existing = await tx.match.findUnique({
          where: { user1Id_user2Id: { user1Id, user2Id } },
          select: { id: true, status: true },
        });

        const blockedNow = await tx.block.findFirst({
          where: {
            OR: [
              { blockerUserId: fromUserId, blockedUserId: toUserId },
              { blockerUserId: toUserId, blockedUserId: fromUserId },
            ],
          },
          select: { id: true },
        });
        if (blockedNow) {
          if (existing?.status === 'ACTIVE') {
            await tx.match.update({ where: { id: existing.id }, data: { status: 'BLOCKED' } });
          }
          return { isMatch: false as const };
        }

        const match = await tx.match.upsert({
          where: {
            user1Id_user2Id: { user1Id, user2Id },
          },
          update: {},
          create: {
            user1: { connect: { id: user1Id } },
            user2: { connect: { id: user2Id } },
          },
        });

        // A previously BLOCKED or UNMATCHED match is not revived by new likes.
        if (match.status !== 'ACTIVE') {
          return { isMatch: false as const };
        }
        return { isMatch: true as const, matchId: match.id, created: !existing };
      });

      if (!outcome.isMatch) {
        return { success: true, isMatch: false };
      }

      this.logger.log(`Match created: ${user1Id} <-> ${user2Id}`);
      if (outcome.created) {
        // After commit, fire-and-forget: a push failure never affects the like.
        void this.notifications
          .notifyNewMatch(user1Id, user2Id, outcome.matchId)
          .catch((error: unknown) => this.logger.warn(`Match push failed: ${String(error)}`));
      }
      const baseContext = pickOpeningContext([
        {
          fromUserId,
          note: ownLike?.note ?? null,
          targetType: ownLike?.targetType ?? null,
          targetId: ownLike?.targetId ?? null,
          createdAt: ownLike?.createdAt ?? new Date(),
        },
        {
          fromUserId: toUserId,
          note: mutualLike?.note ?? null,
          targetType: mutualLike?.targetType ?? null,
          targetId: mutualLike?.targetId ?? null,
          createdAt: mutualLike?.createdAt ?? new Date(),
        },
      ]);
      // The liked item belongs to the person who received that like.
      const [openingContext] = await attachOpeningItems(this.prisma, [
        {
          context: baseContext,
          ownerUserId: baseContext?.fromUserId === fromUserId ? toUserId : fromUserId,
        },
      ]);
      return {
        success: true,
        isMatch: true,
        matchId: outcome.matchId,
        ...(openingContext ? { openingContext } : {}),
      };
    }

    return { success: true, isMatch: false };
  }

  /**
   * The user's own live likes, including the private note only the liker may read.
   */
  async getSentLikes(userId: string) {
    const blockedIds = await this.getBlockedUserIds(userId);
    const likes = await this.prisma.like.findMany({
      where: {
        fromUserId: userId,
        expiresAt: { gt: new Date() },
        toUserId: { notIn: blockedIds },
        // T-075: no "listed but 404": a paused recipient's entry returns when they resume
        toUser: { accountStatus: 'ACTIVE', deletedAt: null, profilePausedAt: null },
      },
      select: {
        id: true,
        toUserId: true,
        createdAt: true,
        expiresAt: true,
        targetType: true,
        targetId: true,
        note: true,
        privateNote: true,
      },
      orderBy: { createdAt: 'desc' },
      take: LIKES_LIST_LIMIT,
    });
    this.warnIfCapped('getSentLikes', likes.length);
    return {
      likes: likes.map((l) => ({
        id: l.id,
        toUserId: l.toUserId,
        createdAt: l.createdAt,
        expiresAt: l.expiresAt,
        target: l.targetType ? { type: l.targetType, id: l.targetId } : null,
        note: l.note,
        privateNote: l.privateNote,
      })),
    };
  }

  /**
   * Check that the liked item belongs to the liked user and can be seen. Anything else is
   * the same 400, so the response never says whether the id exists for another user.
   */
  private async resolveLikeTarget(
    toUserId: string,
    content: LikeContent
  ): Promise<{ type: LikeTargetType; id: string | null } | null> {
    const { targetType, targetId } = content;
    if (!targetType) {
      if (targetId) throw this.invalidTarget();
      return null;
    }
    if (targetType === 'voice' && !targetId) {
      const profile = await this.prisma.profile.findUnique({
        where: { userId: toUserId },
        select: { voiceNoteUrl: true },
      });
      if (!profile?.voiceNoteUrl) throw this.invalidTarget();
      return { type: 'voice', id: null };
    }
    if (!targetId) throw this.invalidTarget();

    const found =
      targetType === 'photo'
        ? await this.prisma.photo.findFirst({
            where: { id: targetId, profile: { userId: toUserId } },
            select: { id: true },
          })
        : await this.prisma.profilePrompt.findFirst({
            where: {
              id: targetId,
              profile: { userId: toUserId },
              ...(targetType === 'voice' ? { voiceUrl: { not: null } } : {}),
            },
            select: { id: true },
          });
    if (!found) throw this.invalidTarget();
    return { type: targetType, id: targetId };
  }

  /** Refuses a paused sender; returns the sender's timezone (null = UTC day) for the allowance. */
  private async assertSenderNotPaused(userId: string): Promise<{ timezone: string | null }> {
    const sender = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { profilePausedAt: true, timezone: true },
    });
    if (sender?.profilePausedAt) {
      throw new ConflictException({
        statusCode: 409,
        error: 'Conflict',
        message: 'Your profile is paused. Resume it to like new people.',
        code: PROFILE_PAUSED,
      });
    }
    return { timezone: sender?.timezone ?? null };
  }

  /** List cut at the cap; no paging yet. No user id in the log. */
  private warnIfCapped(method: string, count: number): void {
    if (count >= LIKES_LIST_LIMIT) {
      this.logger.warn(`${method} hit its limit (${LIKES_LIST_LIMIT}); the list may be truncated`);
    }
  }

  private invalidTarget(): BadRequestException {
    return new BadRequestException({
      statusCode: 400,
      error: 'Bad Request',
      message: 'That item cannot be liked',
      code: LIKE_TARGET_INVALID,
    });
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
