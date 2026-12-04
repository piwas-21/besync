/**
 * Conversation creation and small lookups of the chat service.
 *
 * @module Communication/Chat
 */

import type { Logger } from '@nestjs/common';
import { NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../../../common/prisma/prisma.service';
import { assertConversationOpen } from './chat.access';
import { NOT_PARTICIPANT, isParticipant, refusal } from './chat.shared';

/**
 * Create (or return) the conversation for a match.
 *
 * The caller must be one of the two users, the match must be ACTIVE and the
 * pair must not be blocked / suspended (403 otherwise).
 */
export async function createConversationForMatch(
  prisma: PrismaService,
  logger: Logger,
  userId: string,
  matchId: string
): Promise<string> {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { id: true, user1Id: true, user2Id: true, status: true },
  });
  if (!match) {
    throw new NotFoundException('Match not found');
  }
  if (!isParticipant({ match }, userId)) {
    throw refusal('You are not a participant in this match', NOT_PARTICIPANT);
  }
  await assertConversationOpen(prisma, { match });

  const existing = await prisma.conversation.findUnique({
    where: { matchId },
  });

  if (existing) {
    return existing.id;
  }

  const conversation = await prisma.conversation.create({
    data: { matchId },
  });

  logger.log(`Conversation created for match ${matchId}`);
  return conversation.id;
}

/** Conversation id for a pair of users, if any. */
export async function findConversationIdBetween(
  prisma: PrismaService,
  userA: string,
  userB: string
): Promise<string | null> {
  const conversation = await prisma.conversation.findFirst({
    where: {
      match: {
        OR: [
          { user1Id: userA, user2Id: userB },
          { user1Id: userB, user2Id: userA },
        ],
      },
    },
    select: { id: true },
  });
  return conversation?.id ?? null;
}

/** True when the user exists and their account is ACTIVE. */
export async function isUserAccountActive(prisma: PrismaService, userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { accountStatus: true },
  });
  return user?.accountStatus === 'ACTIVE';
}
