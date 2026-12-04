/**
 * The checks before a like is written: the liked item, the sender's pause, blocks between the pair.
 * Plain functions over `prisma`; `DiscoveryService.likeProfile` calls them in order.
 *
 * @module Connection/Discovery
 */

import { BadRequestException, ConflictException } from '@nestjs/common';
import type { PrismaService } from '../../../common/prisma/prisma.service';
import { PROFILE_PAUSED } from '../../identity/dto/profile-pause.dto';
import type { LikeTargetType } from '../dto/discovery.dto';
import { LIKE_TARGET_INVALID, type LikeContent } from './discovery-service-types';

/** Is there a block between the pair, in either direction? */
export async function hasBlockBetween(
  db: Pick<PrismaService, 'block'>,
  userA: string,
  userB: string
): Promise<boolean> {
  const block = await db.block.findFirst({
    where: {
      OR: [
        { blockerUserId: userA, blockedUserId: userB },
        { blockerUserId: userB, blockedUserId: userA },
      ],
    },
    select: { id: true },
  });
  return !!block;
}

/** Refuses a paused sender; returns the sender's timezone (null = UTC day) for the allowance. */
export async function assertSenderNotPaused(
  prisma: Pick<PrismaService, 'user'>,
  userId: string
): Promise<{ timezone: string | null }> {
  const sender = await prisma.user.findUnique({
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

export function invalidTarget(): BadRequestException {
  return new BadRequestException({
    statusCode: 400,
    error: 'Bad Request',
    message: 'That item cannot be liked',
    code: LIKE_TARGET_INVALID,
  });
}

type TargetDb = Pick<PrismaService, 'profile' | 'photo' | 'profilePrompt'>;

async function findLikedItem(
  prisma: TargetDb,
  toUserId: string,
  targetType: LikeTargetType,
  targetId: string
) {
  if (targetType === 'photo') {
    return prisma.photo.findFirst({
      where: { id: targetId, profile: { userId: toUserId } },
      select: { id: true },
    });
  }
  return prisma.profilePrompt.findFirst({
    where: {
      id: targetId,
      profile: { userId: toUserId },
      ...(targetType === 'voice' ? { voiceUrl: { not: null } } : {}),
    },
    select: { id: true },
  });
}

/**
 * Check that the liked item belongs to the liked user and can be seen. Anything else is
 * the same 400, so the response never says whether the id exists for another user.
 */
export async function resolveLikeTarget(
  prisma: TargetDb,
  toUserId: string,
  content: LikeContent
): Promise<{ type: LikeTargetType; id: string | null } | null> {
  const { targetType, targetId } = content;
  if (!targetType) {
    if (targetId) throw invalidTarget();
    return null;
  }
  if (targetType === 'voice' && !targetId) {
    const profile = await prisma.profile.findUnique({
      where: { userId: toUserId },
      select: { voiceNoteUrl: true },
    });
    if (!profile?.voiceNoteUrl) throw invalidTarget();
    return { type: 'voice', id: null };
  }
  if (!targetId) throw invalidTarget();

  const found = await findLikedItem(prisma, toUserId, targetType, targetId);
  if (!found) throw invalidTarget();
  return { type: targetType, id: targetId };
}
