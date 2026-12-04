/**
 * Closing a conversation kindly (T-073): the transactional part.
 *
 * @module Communication/Chat
 */

import { NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../../../common/prisma/prisma.service';
import type { Message } from '../../../../prisma/generated/prisma/client';
import { cancelOpenDatePlans } from '../date-planner/cancel-open-plans';
import { CLOSE_MESSAGES, CloseMessageKey } from '../dto';
import { messageExpiresAt } from './chat.shared';

export interface ClosedConversation {
  match: { id: string; user1Id: string; user2Id: string; status: string };
  message: Message;
}

/**
 * One final fixed message from the user, then the match is UNMATCHED for both. Not a participant,
 * unknown id and an already closed (or blocked) conversation all answer 404.
 */
export async function closeConversationTx(
  prisma: PrismaService,
  userId: string,
  conversationId: string,
  messageKey: CloseMessageKey
): Promise<ClosedConversation> {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { match: { select: { id: true, user1Id: true, user2Id: true, status: true } } },
  });
  const match = conversation?.match;
  if (!match || (match.user1Id !== userId && match.user2Id !== userId)) {
    throw new NotFoundException('Conversation not found');
  }

  const expiresAt = messageExpiresAt();

  // Compare-and-set on ACTIVE: of two parallel closes only one writes the message.
  const message = await prisma.$transaction(async (tx) => {
    // Same lock order as the date planner: conversation row first, then match and plans
    await tx.$queryRaw`SELECT "id" FROM "conversations" WHERE "id" = ${conversationId}::uuid FOR UPDATE`;
    const { count } = await tx.match.updateMany({
      where: { id: match.id, status: 'ACTIVE' },
      data: { status: 'UNMATCHED' },
    });
    if (count === 0) return null;
    // T-071: a closed chat keeps no date plan: cancelled silently, check-ins and evenings gone
    await cancelOpenDatePlans(tx, { conversationId });
    return tx.message.create({
      data: {
        conversationId,
        senderId: userId,
        content: CLOSE_MESSAGES[messageKey],
        systemKey: messageKey,
        expiresAt,
      },
    });
  });
  if (!message) {
    throw new NotFoundException('Conversation not found');
  }
  return { match, message };
}
