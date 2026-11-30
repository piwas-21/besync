/**
 * Received Likes Service (T-119 / T-125)
 *
 * Two views of the likes a user received:
 * - summary (any user): a count plus WHAT was liked. Never who (privacy rules in
 *   docs/tasks/T-119.md). Free callers get no block filter: a recipient-controlled filter
 *   would let block -> read count -> unblock test a single person.
 * - list (Premium): who liked, with the public details embedded (no per-liker profile call).
 *
 * @module Connection/ReceivedLikes
 */

import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { calculateAge } from '../../identity/dto/public-profile.dto';
import { isPhotoVerified, pickLeadPhoto } from '../../identity/services/photo-verification';

export const LIKES_LIST_LIMIT = 100;

export interface LikeTarget {
  type: string;
  id: string | null;
}

export interface ReceivedLikesSummary {
  count: number;
  identityVisible: boolean;
  items: { target: LikeTarget | null }[];
}

export interface ReceivedLiker {
  id: string;
  displayName: string;
  age: number;
  photoUrl: string | null;
  verified: boolean;
}

const toTarget = (type: string | null, id: string | null): LikeTarget | null =>
  type ? { type, id } : null;

@Injectable()
export class ReceivedLikesService {
  private readonly logger = new Logger(ReceivedLikesService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Count and liked items. The select is `targetType` and `targetId` only: the sender, the
   * like id, notes and timestamps never leave the database for this call.
   */
  async getSummary(userId: string, isPremium: boolean): Promise<ReceivedLikesSummary> {
    const where = await this.buildWhere(userId, isPremium);
    const [count, rows] = await Promise.all([
      this.prisma.like.count({ where }),
      this.prisma.like.findMany({
        where,
        select: { targetType: true, targetId: true },
        orderBy: { createdAt: 'desc' },
        take: LIKES_LIST_LIMIT,
      }),
    ]);
    return {
      count,
      identityVisible: isPremium,
      items: rows.map((r) => ({ target: toTarget(r.targetType, r.targetId) })),
    };
  }

  /**
   * Premium list: likes that are alive, newest first, without the sender's private note,
   * blocked pairs left out, liker details from one relation select.
   */
  async getList(userId: string) {
    const where = await this.buildWhere(userId, true);
    const likes = await this.prisma.like.findMany({
      where,
      select: {
        id: true,
        fromUserId: true,
        createdAt: true,
        expiresAt: true,
        targetType: true,
        targetId: true,
        note: true,
        fromUser: {
          select: {
            photoVerified: true,
            photoVerifiedPhotoId: true,
            soulIdVerified: true,
            profile: {
              select: {
                displayName: true,
                dateOfBirth: true,
                photos: {
                  orderBy: { order: 'asc' },
                  select: { id: true, url: true, isPrimary: true, order: true, createdAt: true },
                },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: LIKES_LIST_LIMIT,
    });
    if (likes.length >= LIKES_LIST_LIMIT) {
      this.logger.warn(`getList hit its limit (${LIKES_LIST_LIMIT}); the list may be truncated`);
    }

    const now = new Date();
    const result = [];
    for (const l of likes) {
      const profile = l.fromUser?.profile;
      if (!l.fromUser || !profile) continue; // no profile row: nothing to show
      const lead = pickLeadPhoto(profile.photos);
      const liker: ReceivedLiker = {
        id: l.fromUserId,
        displayName: profile.displayName,
        age: calculateAge(profile.dateOfBirth, now),
        photoUrl: lead?.url ?? null,
        verified: isPhotoVerified(l.fromUser, lead?.id) || l.fromUser.soulIdVerified === true,
      };
      result.push({
        id: l.id,
        fromUserId: l.fromUserId,
        createdAt: l.createdAt,
        expiresAt: l.expiresAt,
        target: toTarget(l.targetType, l.targetId),
        note: l.note,
        liker,
      });
    }
    return { likes: result };
  }

  private async buildWhere(userId: string, applyBlocks: boolean) {
    // Free callers: no block and no report filter. Both are recipient-controlled, so they
    // would be oracles (act, read count, undo). Reports are left out for the same reason.
    const hiddenIds = applyBlocks ? await this.getHiddenUserIds(userId) : null;
    return {
      toUserId: userId,
      expiresAt: { gt: new Date() },
      ...(hiddenIds ? { fromUserId: { notIn: hiddenIds } } : {}),
      // T-075: a paused sender's pending likes are hidden (not deleted) until they resume
      fromUser: { accountStatus: 'ACTIVE' as const, deletedAt: null, profilePausedAt: null },
    };
  }

  /** Blocked or reported, in either direction. */
  private async getHiddenUserIds(userId: string): Promise<string[]> {
    const [blocked, reports] = await Promise.all([
      this.getBlockedUserIds(userId),
      this.prisma.report.findMany({
        where: { OR: [{ reporterId: userId }, { reportedId: userId }] },
        select: { reporterId: true, reportedId: true },
      }),
    ]);
    const reported = reports.map((r) => (r.reporterId === userId ? r.reportedId : r.reporterId));
    return [...new Set([...blocked, ...reported])];
  }

  private async getBlockedUserIds(userId: string): Promise<string[]> {
    const blocks = await this.prisma.block.findMany({
      where: { OR: [{ blockerUserId: userId }, { blockedUserId: userId }] },
      select: { blockerUserId: true, blockedUserId: true },
    });
    return blocks.map((b) => (b.blockerUserId === userId ? b.blockedUserId : b.blockerUserId));
  }
}
