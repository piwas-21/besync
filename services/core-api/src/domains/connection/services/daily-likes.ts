/**
 * The daily like allowance (T-197): one allowance, one count.
 *
 * The feed's `remainingPicks` and the `likeProfile` check both count through `todaysPickedUserIds`
 * (the likes the user created since the start of their own day, replies excluded), so they cannot disagree.
 * A repeat like of someone already liked today refreshes that row and spends no new pick;
 * a repeat like of someone liked on an earlier day restarts `createdAt`, so it counts as
 * today's pick and is checked like any new like. A like sent as a reply to a received like
 * (`isResponse`, T-221) is neither checked nor counted: answering is not asking.
 */

import { HttpException, HttpStatus } from '@nestjs/common';
import type { PrismaService } from '../../../common/prisma/prisma.service';
import { startOfUserDay } from '../../../common/time/user-day';
import { activeLikeWhere } from './like-exclusion';

export const DEFAULT_DAILY_PICKS = 10;
export const PREMIUM_DAILY_PICKS = 25;

/** Error code of the 429 a like gets once today's allowance is used up. */
export const DAILY_LIKES_REACHED = 'DAILY_LIKES_REACHED';

export const dailyLikeLimit = (isPremium: boolean): number =>
  isPremium ? PREMIUM_DAILY_PICKS : DEFAULT_DAILY_PICKS;

/** Picks left today; never negative. */
export const remainingPicks = (dailyLimit: number, usedToday: number): number =>
  Math.max(0, dailyLimit - usedToday);

/** The start of the user's current day (their timezone, else UTC). */
export async function loadUserDayStart(
  db: Pick<PrismaService, 'user'>,
  userId: string,
  now: Date = new Date()
): Promise<Date> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { timezone: true } });
  return startOfUserDay(now, user?.timezone ?? null);
}

/** Who the user liked since `dayStart`. Its length is the number of picks spent today. */
export async function todaysLikedUserIds(
  db: Pick<PrismaService, 'like'>,
  userId: string,
  dayStart: Date
): Promise<string[]> {
  const likes = await db.like.findMany({
    where: activeLikeWhere(userId, dayStart),
    select: { toUserId: true },
  });
  return likes.map((l) => l.toUserId);
}

/**
 * Who the user spent a daily pick on since `dayStart`. A reply to a received like (`isResponse`,
 * T-221) spends no pick, so it is left out here. Feed hiding and pass-undo keep using
 * `todaysLikedUserIds`, which includes replies: a liked-back profile must stay out of Discover.
 */
export async function todaysPickedUserIds(
  db: Pick<PrismaService, 'like'>,
  userId: string,
  dayStart: Date
): Promise<string[]> {
  const likes = await db.like.findMany({
    where: { ...activeLikeWhere(userId, dayStart), isResponse: false },
    select: { toUserId: true },
  });
  return likes.map((l) => l.toUserId);
}

/**
 * Throws 429 DAILY_LIKES_REACHED when liking `toUserId` would spend a pick beyond the limit.
 * Someone already liked today is a refresh, not a new pick, so it passes at the limit.
 */
export function assertWithinDailyLikes(
  likedToday: readonly string[],
  toUserId: string,
  dailyLimit: number
): void {
  if (likedToday.includes(toUserId)) return;
  if (likedToday.length < dailyLimit) return;
  throw new HttpException(
    {
      statusCode: HttpStatus.TOO_MANY_REQUESTS,
      error: 'Too Many Requests',
      message: `You have used your ${dailyLimit} likes for today`,
      code: DAILY_LIKES_REACHED,
      dailyLimit,
    },
    HttpStatus.TOO_MANY_REQUESTS
  );
}

/**
 * Per-user transaction-scoped advisory lock: parallel likes from one user queue up, so the
 * count read after it is the count the write is judged against. Held until commit/rollback.
 */
export async function lockUserLikes(
  tx: Pick<PrismaService, '$queryRaw'>,
  userId: string
): Promise<void> {
  const key = `likes:${userId}`;
  await tx.$queryRaw`SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext(${key}))) AS advisory`;
}
