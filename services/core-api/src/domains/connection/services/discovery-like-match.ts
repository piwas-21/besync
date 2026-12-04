/**
 * What happens after a like when the other person already liked back: the match, its push and
 * its opening context. A plain function over its collaborators; `DiscoveryService.likeProfile`
 * calls it.
 *
 * @module Connection/Discovery
 */

import type { Logger } from '@nestjs/common';
import { byCodeUnit } from '../../../common/ordering/code-unit-order';
import type { PrismaService } from '../../../common/prisma/prisma.service';
import type { NotificationsService } from '../../notifications/services/notifications.service';
import { hasBlockBetween } from './discovery-like-target';
import type { LikeResult } from './discovery-service-types';
import {
  attachOpeningItems,
  pickOpeningContext,
  type LikeContextRow,
} from './like-opening-context';

export interface MatchDeps {
  prisma: PrismaService;
  notifications: NotificationsService;
  logger: Logger;
}

/** The fields of a like that feed the opening context. */
type LikeFields = Omit<LikeContextRow, 'fromUserId'>;

type MatchOutcome = { isMatch: false } | { isMatch: true; matchId: string; created: boolean };

/**
 * Create the match with the pair in code-unit order, the same order Sync Signal accept and the
 * paused-profile lookup use, so every path finds the same row.
 *
 * The block is re-checked in the transaction BEFORE the upsert: a blocked pair gets no new match
 * row at all (T-119: a silent BLOCKED row would hide the other person's like from the
 * received-likes count, which tells a free user who liked them). An existing ACTIVE match is
 * turned BLOCKED. A previously BLOCKED or UNMATCHED match is not revived by new likes.
 */
async function upsertMatch(
  prisma: PrismaService,
  fromUserId: string,
  toUserId: string,
  user1Id: string,
  user2Id: string
): Promise<MatchOutcome> {
  return prisma.$transaction(async (tx): Promise<MatchOutcome> => {
    // Only a brand-new match is announced; a repeated like on an existing
    // match must not push again.
    const existing = await tx.match.findUnique({
      where: { user1Id_user2Id: { user1Id, user2Id } },
      select: { id: true, status: true },
    });

    if (await hasBlockBetween(tx, fromUserId, toUserId)) {
      if (existing?.status === 'ACTIVE') {
        await tx.match.update({ where: { id: existing.id }, data: { status: 'BLOCKED' } });
      }
      return { isMatch: false };
    }

    const match = await tx.match.upsert({
      where: { user1Id_user2Id: { user1Id, user2Id } },
      update: {},
      create: {
        user1: { connect: { id: user1Id } },
        user2: { connect: { id: user2Id } },
      },
    });

    // A previously BLOCKED or UNMATCHED match is not revived by new likes.
    if (match.status !== 'ACTIVE') return { isMatch: false };
    return { isMatch: true, matchId: match.id, created: !existing };
  });
}

async function openingContextOf(
  prisma: PrismaService,
  fromUserId: string,
  toUserId: string,
  ownLike: LikeFields,
  mutualLike: LikeFields | null
) {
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
  const [openingContext] = await attachOpeningItems(prisma, [
    {
      context: baseContext,
      ownerUserId: baseContext?.fromUserId === fromUserId ? toUserId : fromUserId,
    },
  ]);
  return openingContext;
}

/** The like was answered by an active like: create the match (unless blocked) and report it. */
export async function completeMutualLike(
  deps: MatchDeps,
  fromUserId: string,
  toUserId: string,
  ownLike: LikeFields,
  mutualLike: LikeFields | null
): Promise<LikeResult> {
  const { prisma, notifications, logger } = deps;
  const [user1Id, user2Id] = [fromUserId, toUserId].sort(byCodeUnit) as [string, string];
  const outcome = await upsertMatch(prisma, fromUserId, toUserId, user1Id, user2Id);

  if (!outcome.isMatch) {
    return { success: true, isMatch: false };
  }

  logger.log(`Match created: ${user1Id} <-> ${user2Id}`);
  if (outcome.created) {
    // After commit, fire-and-forget: a push failure never affects the like.
    void notifications
      .notifyNewMatch(user1Id, user2Id, outcome.matchId)
      .catch((error: unknown) => logger.warn(`Match push failed: ${String(error)}`));
  }
  const openingContext = await openingContextOf(prisma, fromUserId, toUserId, ownLike, mutualLike);
  return {
    success: true,
    isMatch: true,
    matchId: outcome.matchId,
    ...(openingContext ? { openingContext } : {}),
  };
}
