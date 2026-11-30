/**
 * Received Likes Service (T-119 / T-125 / T-221)
 *
 * Views of the likes a user received (all use ONE where, so they can never disagree):
 * - summary (any user): a count plus WHAT was liked, no sender data.
 * - next (any user, T-221): the next like, one at a time, with the liker's public card, the
 *   liked item and the comment. Comments first, then newest first.
 * - list (Premium): the whole list at once, with the public details embedded.
 *
 * Count-oracle decision (T-221, supersedes T-119 rule 3): blocks and reports are filtered for
 * everyone. Free users now see every unblocked liker one at a time, so a block-then-compare
 * trick can only reveal what the stream shows anyway. See docs/tasks/LEDGER.md decisions.
 *
 * "Inactive sender" = account not ACTIVE, deleted, paused, or without a profile. A like only
 * lives 72 h and is created by an authenticated action, so the sender was active within that
 * window; no separate last-active field is needed.
 *
 * @module Connection/ReceivedLikes
 */

import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { LIKES_LIST_LIMIT } from '../connection.constants';
import { DiscoveryService, type LikeResult } from './discovery.service';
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

/** One received like as the one-at-a-time view shows it (T-221). */
export interface NextReceivedLike {
  id: string;
  fromUserId: string;
  createdAt: Date;
  expiresAt: Date;
  target: LikeTarget | null;
  note: string | null;
  liker: ReceivedLiker;
}

export interface NextReceivedLikeResult {
  /** `null` when nobody is waiting. */
  like: NextReceivedLike | null;
  /** Everybody waiting, including `like` (the "3 people liked you" counter). */
  count: number;
}

export interface ReceivedLiker {
  id: string;
  displayName: string;
  age: number;
  photoUrl: string | null;
  verified: boolean;
}

/** What a received like needs: ids, target, comment and the sender's public card parts. */
const LIKE_SELECT = {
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
            orderBy: { order: 'asc' as const },
            select: { id: true, url: true, isPrimary: true, order: true, createdAt: true },
          },
        },
      },
    },
  },
} as const;

interface LikerRow {
  fromUserId: string;
  fromUser: {
    photoVerified: boolean;
    photoVerifiedPhotoId: string | null;
    soulIdVerified: boolean;
    profile: {
      displayName: string;
      dateOfBirth: Date;
      photos: readonly {
        id: string;
        url: string;
        isPrimary: boolean;
        order: number;
        createdAt: Date;
      }[];
    } | null;
  } | null;
}

const toTarget = (type: string | null, id: string | null): LikeTarget | null =>
  type ? { type, id } : null;

@Injectable()
export class ReceivedLikesService {
  private readonly logger = new Logger(ReceivedLikesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly discovery: DiscoveryService
  ) {}

  /**
   * Count and liked items. The select is `targetType` and `targetId` only: the sender, the
   * like id, notes and timestamps never leave the database for this call.
   */
  async getSummary(userId: string, isPremium: boolean): Promise<ReceivedLikesSummary> {
    const where = await this.buildWhere(userId);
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
    const where = await this.buildWhere(userId);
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
      const liker = this.toLiker(l, now);
      if (!liker) continue; // no profile row: nothing to show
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

  /**
   * The next like for the one-at-a-time view (T-221), free and Premium alike. Likes with a
   * comment come first, then the rest, each newest first. Nothing advances on read: the like
   * leaves the stream when the receiver likes back, passes, or it expires.
   */
  async getNext(userId: string): Promise<NextReceivedLikeResult> {
    const where = await this.buildWhere(userId);
    const [count, withComment] = await Promise.all([
      this.prisma.like.count({ where }),
      this.prisma.like.findFirst({
        where: { ...where, note: { not: null } },
        select: LIKE_SELECT,
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    const row =
      withComment ??
      (await this.prisma.like.findFirst({
        where,
        select: LIKE_SELECT,
        orderBy: { createdAt: 'desc' },
      }));
    const liker = row ? this.toLiker(row, new Date()) : null;
    if (!row || !liker) return { like: null, count };
    return {
      like: {
        id: row.id,
        fromUserId: row.fromUserId,
        createdAt: row.createdAt,
        expiresAt: row.expiresAt,
        target: toTarget(row.targetType, row.targetId),
        note: row.note,
        liker,
      },
      count,
    };
  }

  /**
   * "Like back" on a received like. The like must be one the caller can see right now (same
   * where as the stream), so this can never be used to probe who liked them. A reply spends no
   * daily pick: it answers a like, it does not start one (T-221 decision). Everything else
   * (blocks, pause, the match itself) is the normal like path.
   */
  async likeBack(userId: string, likeId: string, isPremium: boolean): Promise<LikeResult> {
    const where = await this.buildWhere(userId);
    const like = await this.prisma.like.findFirst({
      where: { ...where, id: likeId },
      select: { fromUserId: true },
    });
    if (!like) throw new NotFoundException('Like not found');
    return this.discovery.likeProfile(userId, like.fromUserId, {}, isPremium, { isResponse: true });
  }

  private toLiker(l: LikerRow, now: Date): ReceivedLiker | null {
    const profile = l.fromUser?.profile;
    if (!l.fromUser || !profile) return null;
    const lead = pickLeadPhoto(profile.photos);
    return {
      id: l.fromUserId,
      displayName: profile.displayName,
      age: calculateAge(profile.dateOfBirth, now),
      photoUrl: lead?.url ?? null,
      verified: isPhotoVerified(l.fromUser, lead?.id) || l.fromUser.soulIdVerified === true,
    };
  }

  private findListRows(where: Awaited<ReturnType<ReceivedLikesService['buildWhere']>>) {
    return this.prisma.like.findMany({
      where,
      select: LIKE_SELECT,
      orderBy: { createdAt: 'desc' },
      take: LIKES_LIST_LIMIT,
    });
  }

  /**
   * The one filter behind the count, the summary items, the stream and the list. Blocks and
   * reports (both directions) and matches leave for everyone, so the free counter always equals
   * what the one-at-a-time view will show (T-221).
   */
  private async buildWhere(userId: string) {
    const [matchedIds, hiddenIds] = await Promise.all([
      this.getMatchedUserIds(userId),
      this.getHiddenUserIds(userId),
    ]);
    const excluded = [...new Set([...matchedIds, ...hiddenIds])];
    return {
      toUserId: userId,
      expiresAt: { gt: new Date() },
      dismissedAt: null,
      ...(excluded.length > 0 ? { fromUserId: { notIn: excluded } } : {}),
      // T-075: a paused sender's pending likes are hidden (not deleted) until they resume
      // profile: the card needs a profile row, so the count matches what can be shown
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
