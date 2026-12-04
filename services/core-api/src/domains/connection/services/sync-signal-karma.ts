/**
 * Karma rewards of a Sync Signal (bounded, see the rules in sync-signal.service.ts).
 */

import type { Logger } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import {
  DAY_MS,
  KARMA_COLUMN_MAX,
  KARMA_SIGNAL_CEILING,
  MIN_SENDER_ACCOUNT_AGE_DAYS,
  RECEIVER_KARMA_BOOST,
  SENDER_KARMA_BOOST,
} from './sync-signal.constants';

/** Accounts younger than MIN_SENDER_ACCOUNT_AGE_DAYS (or of unknown age) earn no karma. */
export function senderOldEnoughForKarma(createdAt: Date | null): boolean {
  if (!createdAt) return false;
  return Date.now() - new Date(createdAt).getTime() >= MIN_SENDER_ACCOUNT_AGE_DAYS * DAY_MS;
}

/**
 * Add `boost` to a user's karma without ever exceeding the ceiling (and so never
 * overflowing the Decimal(3,1) column). Two atomic conditional updates, no read first:
 * a plain increment while there is room, otherwise a clamp up to the ceiling. A score
 * already at/above the ceiling is left alone.
 */
export async function boostKarma(
  prisma: Pick<PrismaService, 'profile'>,
  userId: string,
  boost: number
): Promise<void> {
  const ceiling = Math.min(KARMA_SIGNAL_CEILING, KARMA_COLUMN_MAX);
  const room = Number((ceiling - boost).toFixed(1));

  const incremented = await prisma.profile.updateMany({
    where: { userId, karmaScore: { lte: room } },
    data: { karmaScore: { increment: boost } },
  });
  if (incremented.count > 0) return;

  await prisma.profile.updateMany({
    where: { userId, karmaScore: { gt: room, lt: ceiling } },
    data: { karmaScore: ceiling },
  });
}

/**
 * Apply Karma boosts to sender and receiver.
 * The receiver boost is skipped once the receiver hit the daily cap.
 */
export async function applyKarmaBoosts(
  prisma: Pick<PrismaService, 'profile'>,
  logger: Pick<Logger, 'log'>,
  senderId: string,
  receiverId: string,
  receiverEligible: boolean
): Promise<void> {
  await boostKarma(prisma, senderId, SENDER_KARMA_BOOST);

  if (receiverEligible) {
    await boostKarma(prisma, receiverId, RECEIVER_KARMA_BOOST);
  }

  const receiverPart = receiverEligible ? `+${RECEIVER_KARMA_BOOST}` : 'capped (daily limit)';
  logger.log(`Karma applied: sender +${SENDER_KARMA_BOOST}, receiver ${receiverPart}`);
}
