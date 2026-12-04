/**
 * Conversation lookups and the safety gate every chat action goes through.
 *
 * @module Communication/Chat
 */

import { NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../../../common/prisma/prisma.service';
import { CONVERSATION_UNAVAILABLE, refusal } from './chat.shared';

/**
 * Get conversation with match info for participant validation
 */
export async function getConversationWithParticipants(
  prisma: PrismaService,
  conversationId: string
) {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: { match: true },
  });

  if (!conversation) {
    throw new NotFoundException('Conversation not found');
  }

  return conversation;
}

/**
 * Safety enforcement: the match must be ACTIVE and neither participant
 * may have blocked the other.
 */
export async function assertConversationOpen(
  prisma: PrismaService,
  conversation: {
    match: { user1Id: string; user2Id: string; status: string };
  },
  options: { allowClosed?: boolean } = {}
): Promise<void> {
  const { user1Id, user2Id, status } = conversation.match;
  const closedOk = options.allowClosed === true && status === 'UNMATCHED';
  if (status !== 'ACTIVE' && !closedOk) {
    throw refusal('This conversation is no longer available', CONVERSATION_UNAVAILABLE);
  }

  const [block, users] = await Promise.all([
    prisma.block.findFirst({
      where: {
        OR: [
          { blockerUserId: user1Id, blockedUserId: user2Id },
          { blockerUserId: user2Id, blockedUserId: user1Id },
        ],
      },
      select: { id: true },
    }),
    prisma.user.findMany({
      where: { id: { in: [user1Id, user2Id] } },
      select: { id: true, accountStatus: true },
    }),
  ]);
  const bothActive = users.length === 2 && users.every((u) => u.accountStatus === 'ACTIVE');
  if (block || !bothActive) {
    throw refusal('This conversation is no longer available', CONVERSATION_UNAVAILABLE);
  }
}
