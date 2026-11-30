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
import { LIKES_LIST_LIMIT } from '../connection.constants';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { calculateAge } from '../../identity/dto/public-profile.dto';
import { isPhotoVerified, pickLeadPhoto } from '../../identity/services/photo-verification';

export interface LikeTarget {
  type: string;
  id: string | null;
}

export interface ReceivedLikesSummary {
  count: number;
  identityVisible: boolean;
  items: { target: LikeTarget | null }[];
  /** True when `count` is more than the `items` returned (the list is cut at the cap). */
  truncated: boolean;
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
      truncated: count > rows.length,
    };
  }

  /**
   * Premium list: likes that are alive, newest first, without the sender's private note,
   * blocked pairs left out, liker details from one relation select.
   */
  async getList(userId: string) {
    const where = await this.buildWhere(userId, true);
    const [total, likes] = await Promise.all([
      this.prisma.like.count({ where }),
      this.findListRows(where),
    ]);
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
    // `total` and `truncated` are additive: existing clients keep reading `likes` (T-197)
    return { likes: result, total, truncated: total > likes.length };
  }

  private findListRows(where: Awaited<ReturnType<ReceivedLikesService['buildWhere']>>) {
    return this.prisma.like.findMany({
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
  }

  private async buildWhere(userId: string, applyBlocks: boolean) {
    // Free callers: no block and no report filter. Both are recipient-controlled, so they
    // would be oracles (act, read count, undo). Reports are left out for the same reason.
    // A match already reveals the mutual like and a dismissal needs a like id a free user
    // never has, so those two apply to everyone.
    const [matchedIds, hiddenIds] = await Promise.all([
      this.getMatchedUserIds(userId),
      applyBlocks ? this.getHiddenUserIds(userId) : Promise.resolve([] as string[]),
    ]);
    const excluded = [...new Set([...matchedIds, ...hiddenIds])];
    return {
      toUserId: userId,
      expiresAt: { gt: new Date() },
      dismissedAt: null,
      ...(excluded.length > 0 ? { fromUserId: { notIn: excluded } } : {}),
      // T-075: a paused sender's pending likes are hidden (not deleted) until they resume
      // profile: the list needs a profile row, so the count matches the list length
      fromUser: {
        accountStatus: 'ACTIVE' as const,
        deletedAt: null,
        profilePausedAt: null,
        profile: { isNot: null },
      },
    };
  }

  /** "Not for me": hides the like from the receiver's views. Silent when nothing matches. */
  async dismiss(userId: string, likeId: string): Promise<void> {
    await this.prisma.like.updateMany({
      where: { id: likeId, toUserId: userId, dismissedAt: null },
      data: { dismissedAt: new Date() },
    });
  }

  /**
   * People matched with the user, any status (user ids are stored sorted and lowercase). Any
   * status, so a block (which turns a match BLOCKED and is never undone on unblock) cannot change
   * the free count. likeProfile creates no match row for a blocked pair, so no silent row exists.
   */
  private async getMatchedUserIds(userId: string): Promise<string[]> {
    const me = userId.toLowerCase();
    const matches = await this.prisma.match.findMany({
      where: { OR: [{ user1Id: me }, { user2Id: me }] },
      select: { user1Id: true, user2Id: true },
    });
    return matches.map((m) => (m.user1Id === me ? m.user2Id : m.user1Id));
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
