/**
 * Gates of the Sync Signal flows: who may send, accept, and what a signal may point at.
 */

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { PROFILE_PAUSED } from '../../identity/dto/profile-pause.dto';
import {
  SIGNAL_TARGET_INVALID,
  SIGNAL_VERIFICATION_REQUIRED_MESSAGE,
} from './sync-signal.constants';
import type { SignalTarget } from './sync-signal.types';

export async function isBlockedPair(
  db: Pick<PrismaService, 'block'>,
  a: string,
  b: string
): Promise<boolean> {
  const block = await db.block.findFirst({
    where: {
      OR: [
        { blockerUserId: a, blockedUserId: b },
        { blockerUserId: b, blockedUserId: a },
      ],
    },
    select: { id: true },
  });
  return !!block;
}

/** Receiver gate: not ACTIVE / deleted -> 403, paused -> 409 PROFILE_PAUSED. */
export async function assertReceiverCanAccept(
  prisma: Pick<PrismaService, 'user'>,
  receiverId: string
): Promise<void> {
  const receiver = await prisma.user.findUnique({
    where: { id: receiverId },
    select: { accountStatus: true, deletedAt: true, profilePausedAt: true },
  });
  if (!receiver || receiver.accountStatus !== 'ACTIVE' || receiver.deletedAt) {
    throw new ForbiddenException('Your account cannot accept Sync Signals');
  }
  if (receiver.profilePausedAt) {
    throw new ConflictException({
      statusCode: 409,
      error: 'Conflict',
      message: 'Your profile is paused. Resume it to accept Sync Signals.',
      code: PROFILE_PAUSED,
    });
  }
}

/**
 * Same gate as discovery `likeProfile`, plus sender verification.
 * Self -> 400; inactive or unverified sender -> 403;
 * missing/inactive/deleted/blocked target -> 404.
 * Returns the sender's account creation time and the target's canonical id.
 */
export async function assertCanSignal(
  prisma: Pick<PrismaService, 'user' | 'block'>,
  senderId: string,
  requestedReceiverId: string
): Promise<{ senderCreatedAt: Date | null; senderTimezone: string | null; receiverId: string }> {
  if (senderId === requestedReceiverId) {
    throw new BadRequestException('You cannot send a Sync Signal to yourself');
  }

  const sender = await prisma.user.findUnique({
    where: { id: senderId },
    select: {
      accountStatus: true,
      deletedAt: true,
      emailVerified: true,
      phoneVerified: true,
      createdAt: true,
      profilePausedAt: true,
      timezone: true,
    },
  });

  if (!sender || sender.accountStatus !== 'ACTIVE' || sender.deletedAt) {
    throw new ForbiddenException('Your account cannot send Sync Signals');
  }
  if (!sender.emailVerified && !sender.phoneVerified) {
    throw new ForbiddenException(SIGNAL_VERIFICATION_REQUIRED_MESSAGE);
  }
  // T-075: a paused user must resume before sending anything new.
  if (sender.profilePausedAt) {
    throw new ConflictException({
      statusCode: 409,
      error: 'Conflict',
      message: 'Your profile is paused. Resume it to send Sync Signals.',
      code: PROFILE_PAUSED,
    });
  }

  const target = await prisma.user.findUnique({
    where: { id: requestedReceiverId },
    select: { id: true, accountStatus: true, deletedAt: true, profilePausedAt: true },
  });

  // Inactive accounts and blocked pairs (either direction) look the same as a
  // missing user, so a signal can never reveal a block.
  if (!target || target.accountStatus !== 'ACTIVE' || target.deletedAt || target.profilePausedAt) {
    throw new NotFoundException('User not found');
  }

  // The row we actually found (canonical id) must not be the sender either.
  const receiverId = target.id.toLowerCase();
  if (receiverId === senderId) {
    throw new BadRequestException('You cannot send a Sync Signal to yourself');
  }

  if (await isBlockedPair(prisma, senderId, receiverId)) {
    throw new NotFoundException('User not found');
  }

  return {
    senderCreatedAt: sender.createdAt ?? null,
    senderTimezone: sender.timezone ?? null,
    receiverId,
  };
}

/**
 * The liked photo or prompt must belong to the receiver. Anything else is the same 400, so the
 * response never says whether the id exists for somebody else.
 */
export async function assertTargetBelongsTo(
  prisma: Pick<PrismaService, 'photo' | 'profilePrompt'>,
  receiverId: string,
  target: SignalTarget
): Promise<void> {
  const where = { id: target.id, profile: { userId: receiverId } };
  const found =
    target.type === 'photo'
      ? await prisma.photo.findFirst({ where, select: { id: true } })
      : await prisma.profilePrompt.findFirst({ where, select: { id: true } });
  if (!found) {
    throw new BadRequestException({
      statusCode: 400,
      error: 'Bad Request',
      message: 'That item cannot be used for a Sync Signal',
      code: SIGNAL_TARGET_INVALID,
    });
  }
}
