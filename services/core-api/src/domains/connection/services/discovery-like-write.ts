/**
 * Writes a like under the daily allowance (T-197): the count and the write share one transaction
 * under a per-user advisory lock, so parallel likes queue up and cannot slip past the limit.
 *
 * @module Connection/Discovery
 */

import type { PrismaService } from '../../../common/prisma/prisma.service';
import { startOfUserDay } from '../../../common/time/user-day';
import {
  assertWithinDailyLikes,
  dailyLikeLimit,
  lockUserLikes,
  todaysPickedUserIds,
} from './daily-likes';
import type { LikeTargetType } from '../dto/discovery.dto';
import type { LikeContent, LikeOptions } from './discovery-service-types';

/** Likes last 72 hours (Feature 9). */
const LIKE_TTL_MS = 72 * 60 * 60 * 1000;

export interface LikeWrite {
  fromUserId: string;
  toUserId: string;
  content: LikeContent;
  target: { type: LikeTargetType; id: string | null } | null;
  /** The sender's timezone (null = UTC day), which decides when "today" starts. */
  timezone: string | null;
  isPremium: boolean;
  options: LikeOptions;
}

/**
 * Upserts the like and returns the row. A repeated like is a fresh like: all content fields are
 * overwritten (null when absent) and createdAt restarts, so an old target or note never
 * resurfaces. A refusal throws before the upsert: nothing is written or refreshed. `isPremium` is
 * the server's own subscription check (JWT strategy), never a request field.
 */
export async function writeLike(prisma: PrismaService, write: LikeWrite) {
  const { fromUserId, toUserId, content, target, timezone, isPremium, options } = write;
  // Create the like with 72h expiry (Feature 9)
  const expiresAt = new Date(Date.now() + LIKE_TTL_MS);
  const now = new Date();
  const dayStart = startOfUserDay(now, timezone);
  const dailyLimit = dailyLikeLimit(isPremium);
  const contentFields = {
    targetType: target?.type ?? null,
    targetId: target?.id ?? null,
    note: content.note ?? null,
    privateNote: content.privateNote ?? null,
    createdAt: now,
  };

  return prisma.$transaction(async (tx) => {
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
      where: { fromUserId_toUserId: { fromUserId, toUserId } },
      // dismissedAt: null - a fresh like from the same sender is a new like (T-119)
      update: { expiresAt, dismissedAt: null, ...contentFields, isResponse },
      create: { fromUserId, toUserId, expiresAt, ...contentFields, isResponse },
    });
  });
}
