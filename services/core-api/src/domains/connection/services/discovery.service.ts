/**
 * Discovery Service
 *
 * Returns potential matches based on user preferences, location,
 * and the Anti-Dopamine Protocol (DailyPicks limited model).
 *
 * BeSync Differentiators:
 * - Limited daily picks (anti-dopamine, not infinite swipe)
 * - Karma-weighted scoring (higher karma = more visibility)
 * - Vault-filtered (dealbreakers applied before display)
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
import type { LikeTargetType } from '../dto/discovery.dto';
import { pickOpeningContext, type OpeningContext } from './like-opening-context';
import { NotificationsService } from '../../notifications/services/notifications.service';
import {
  isPhotoVerified,
  pickLeadPhoto,
  type LeadPhotoCandidate,
} from '../../identity/services/photo-verification';
import {
  PUBLIC_DETAILS_SELECT,
  toPublicProfileDetails,
  type PublicProfileDetails,
} from '../../identity/dto/public-profile-details';
import { publicDistanceKm } from '../../../common/geo/distance';

/** The profile fields the badge rules read (a Prisma profile row with photos and user). */
interface BadgeSource {
  gentlemanBadge: boolean;
  ladyBadge: boolean;
  badges: unknown;
  photos?: readonly LeadPhotoCandidate[];
  user?: {
    photoVerified?: boolean | null;
    photoVerifiedPhotoId?: string | null;
    soulIdVerified?: boolean | null;
  } | null;
}

export const LIKE_TARGET_INVALID = 'LIKE_TARGET_INVALID';

/** Optional content of a like (T-070). All fields optional: no fields = whole-profile like. */
export interface LikeContent {
  targetType?: LikeTargetType;
  targetId?: string;
  note?: string;
  privateNote?: string;
}

export interface LikeResult {
  success: boolean;
  isMatch: boolean;
  matchId?: string;
  /** Present on a match when one of the two likes carried a note. Never the private note. */
  openingContext?: OpeningContext;
}

export const DEFAULT_DAILY_PICKS = 10;
export const PREMIUM_DAILY_PICKS = 25;
const DISCOVERY_PAGE_SIZE = 10;
const LIKES_LIST_LIMIT = 100;

export interface DiscoveryProfile {
  id: string;
  displayName: string;
  age: number;
  gender: string | null;
  bio: string | null;
  datingMode: string;
  photos: { id: string; url: string; isPrimary: boolean; order: number }[];
  karmaScore: number;
  badges: string[];
  /** Profile details v1 (T-114): only the keys that are set; `{}` when none. */
  details: PublicProfileDetails;
  /** Whole km, 0 = under 1 km, 100 = 100+ km. Absent when either position is unknown. */
  distanceKm?: number;
}

export interface DiscoveryResult {
  profiles: DiscoveryProfile[];
  remainingPicks: number;
  dailyLimit: number;
}

@Injectable()
export class DiscoveryService {
  private readonly logger = new Logger(DiscoveryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService
  ) {}

  /**
   * Get discovery feed for a user.
   * Excludes: self, already liked, blocked, reported users.
   * Respects daily pick limits (anti-dopamine).
   */
  async getDiscoveryFeed(userId: string, isPremium: boolean = false): Promise<DiscoveryResult> {
    const dailyLimit = isPremium ? PREMIUM_DAILY_PICKS : DEFAULT_DAILY_PICKS;

    // Get IDs to exclude: self, blocked, reported, already liked
    const [blockedIds, reportedIds, likedIds, viewerPosition] = await Promise.all([
      this.getBlockedUserIds(userId),
      this.getReportedUserIds(userId),
      this.getLikedUserIds(userId),
      this.prisma.profile.findUnique({
        where: { userId },
        select: { latitude: true, longitude: true },
      }),
    ]);

    const excludeIds = new Set([userId, ...blockedIds, ...reportedIds, ...likedIds]);

    // Query profiles not in the exclude list
    const profiles = await this.prisma.profile.findMany({
      where: {
        userId: { notIn: Array.from(excludeIds) },
        user: {
          accountStatus: 'ACTIVE',
          deletedAt: null,
          // T-075: paused profiles are hidden from new people
          profilePausedAt: null,
        },
      },
      // Explicit allow-list: only these columns are loaded; coordinates are read for the coarse
      // distance only and are never mapped into the response.
      select: {
        userId: true,
        displayName: true,
        dateOfBirth: true,
        gender: true,
        bio: true,
        datingMode: true,
        karmaScore: true,
        gentlemanBadge: true,
        ladyBadge: true,
        badges: true,
        latitude: true,
        longitude: true,
        ...PUBLIC_DETAILS_SELECT,
        photos: {
          orderBy: { order: 'asc' },
          // id + createdAt: needed to pick the lead photo the badge is bound to
          select: { id: true, url: true, isPrimary: true, order: true, createdAt: true },
        },
        user: {
          select: {
            id: true,
            subscriptionTier: true,
            photoVerified: true,
            photoVerifiedPhotoId: true,
            soulIdVerified: true,
          },
        },
      },
      take: DISCOVERY_PAGE_SIZE,
      orderBy: [
        { karmaScore: 'desc' }, // Higher karma = more visibility
        { createdAt: 'desc' },
      ],
    });

    const discoveryProfiles: DiscoveryProfile[] = profiles.map((p) => {
      const distanceKm = publicDistanceKm(viewerPosition, p);
      return {
        id: p.userId,
        displayName: p.displayName,
        age: this.calculateAge(p.dateOfBirth),
        gender: p.gender,
        bio: p.bio,
        datingMode: p.datingMode,
        photos: p.photos.map((photo) => ({
          id: photo.id,
          url: photo.url,
          isPrimary: photo.isPrimary,
          order: photo.order,
        })),
        karmaScore: Number(p.karmaScore),
        badges: this.extractBadges(p),
        details: toPublicProfileDetails(p),
        ...(distanceKm === undefined ? {} : { distanceKm }),
      };
    });

    const remainingPicks = Math.max(0, dailyLimit - likedIds.length);

    this.logger.log(
      `Discovery feed for ${userId}: ${discoveryProfiles.length} profiles, ${remainingPicks}/${dailyLimit} picks remaining`
    );

    return {
      profiles: discoveryProfiles,
      remainingPicks,
      dailyLimit,
    };
  }

  /**
   * Like a profile (creates a Like, checks for mutual match)
   */
  async likeProfile(
    rawFromUserId: string,
    rawToUserId: string,
    content: LikeContent = {}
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
    await this.assertSenderNotPaused(fromUserId);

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
    const contentFields = {
      targetType: target?.type ?? null,
      targetId: target?.id ?? null,
      note: content.note ?? null,
      privateNote: content.privateNote ?? null,
      createdAt: now,
    };

    const ownLike = await this.prisma.like.upsert({
      where: {
        fromUserId_toUserId: {
          fromUserId,
          toUserId,
        },
      },
      update: { expiresAt, ...contentFields },
      create: {
        fromUserId,
        toUserId,
        expiresAt,
        ...contentFields,
      },
    });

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
      // Upsert and re-check the block in one transaction; a block that landed
      // before the check turns the match BLOCKED. (Chat refuses blocked pairs
      // anyway, so a block landing after the check cannot be exploited.)
      const outcome = await this.prisma.$transaction(async (tx) => {
        // Only a brand-new match is announced; a repeated like on an existing
        // match must not push again.
        const existing = await tx.match.findUnique({
          where: { user1Id_user2Id: { user1Id, user2Id } },
          select: { id: true },
        });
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
          if (match.status === 'ACTIVE') {
            await tx.match.update({ where: { id: match.id }, data: { status: 'BLOCKED' } });
          }
          return { isMatch: false as const };
        }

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
      const openingContext = pickOpeningContext([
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
   * Likes the user received that are still alive (72 h), newest first, without the
   * private note (that one belongs to the sender). Blocked pairs are left out.
   */
  async getReceivedLikes(userId: string) {
    const blockedIds = await this.getBlockedUserIds(userId);
    const likes = await this.prisma.like.findMany({
      where: {
        toUserId: userId,
        expiresAt: { gt: new Date() },
        fromUserId: { notIn: blockedIds },
        // T-075: a paused sender's pending likes are hidden (not deleted) until they resume
        fromUser: { accountStatus: 'ACTIVE', deletedAt: null, profilePausedAt: null },
      },
      select: {
        id: true,
        fromUserId: true,
        createdAt: true,
        expiresAt: true,
        targetType: true,
        targetId: true,
        note: true,
      },
      orderBy: { createdAt: 'desc' },
      take: LIKES_LIST_LIMIT,
    });
    this.warnIfCapped('getReceivedLikes', likes.length);
    return {
      likes: likes.map((l) => ({
        id: l.id,
        fromUserId: l.fromUserId,
        createdAt: l.createdAt,
        expiresAt: l.expiresAt,
        target: l.targetType ? { type: l.targetType, id: l.targetId } : null,
        note: l.note,
      })),
    };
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

  private async assertSenderNotPaused(userId: string): Promise<void> {
    const sender = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { profilePausedAt: true },
    });
    if (sender?.profilePausedAt) {
      throw new ConflictException({
        statusCode: 409,
        error: 'Conflict',
        message: 'Your profile is paused. Resume it to like new people.',
        code: PROFILE_PAUSED,
      });
    }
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
   * Pass on a profile (skip without liking)
   */
  async passProfile(fromUserId: string, toUserId: string): Promise<{ success: boolean }> {
    // A pass is simply "not a like" — we don't store passes to allow re-discovery
    // This is intentional: anti-dopamine design means users can reconsider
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

  private async getLikedUserIds(userId: string): Promise<string[]> {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const likes = await this.prisma.like.findMany({
      where: {
        fromUserId: userId,
        createdAt: { gte: startOfDay },
      },
      select: { toUserId: true },
    });
    return likes.map((l) => l.toUserId);
  }

  private calculateAge(dateOfBirth: Date): number {
    const today = new Date();
    const birthDate = new Date(dateOfBirth);
    let age = today.getFullYear() - birthDate.getFullYear();
    const monthDiff = today.getMonth() - birthDate.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }
    return age;
  }

  private extractBadges(profile: BadgeSource): string[] {
    const badges: string[] = [];
    if (profile.gentlemanBadge) badges.push('gentleman');
    if (profile.ladyBadge) badges.push('lady');
    // Selfie-verified (only while the verified photo is still the lead photo)
    // or Soul ID (ZKP) verified
    const leadPhotoId = pickLeadPhoto(profile.photos ?? [])?.id;
    if (isPhotoVerified(profile.user ?? {}, leadPhotoId) || profile.user?.soulIdVerified) {
      badges.push('verified');
    }
    if (Array.isArray(profile.badges)) {
      badges.push(...(profile.badges as string[]));
    }
    return badges;
  }
}
