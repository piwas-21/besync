/**
 * Message pagination cursor and read-marking for the chat service.
 *
 * @module Communication/Chat
 */

import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../../../common/prisma/prisma.service';
import type { MessageReadResultDto } from '../dto';
import type { ReadReceiptsService } from './read-receipts.service';
import { assertConversationOpen } from './chat.access';
import { NOT_PARTICIPANT, refusal } from './chat.shared';

export interface MessageCursor {
  createdAt: Date;
  id?: string;
}

/**
 * Keyset cursor for message pagination: (createdAt, id) of the last message
 * the client has. `before` (a message id) is resolved to that message's
 * createdAt; `beforeCreatedAt` alone gives a time-only cursor.
 */
export async function resolveCursor(
  prisma: PrismaService,
  conversationId: string,
  before?: string,
  beforeCreatedAt?: string
): Promise<MessageCursor | null> {
  if (before) {
    // Scoped to the conversation so a cursor cannot probe other chats.
    const anchor = await prisma.message.findFirst({
      where: { id: before, conversationId },
      select: { id: true, createdAt: true },
    });
    if (!anchor) {
      throw new BadRequestException('Unknown pagination cursor');
    }
    return { createdAt: anchor.createdAt, id: anchor.id };
  }
  if (beforeCreatedAt) {
    const createdAt = new Date(beforeCreatedAt);
    if (Number.isNaN(createdAt.getTime())) {
      throw new BadRequestException('Invalid beforeCreatedAt');
    }
    return { createdAt };
  }
  return null;
}

/** Prisma filter for rows strictly older than the cursor in (createdAt, id) order. */
export function olderThan(cursor: MessageCursor) {
  if (!cursor.id) {
    return [{ createdAt: { lt: cursor.createdAt } }];
  }
  return [
    { createdAt: { lt: cursor.createdAt } },
    { createdAt: cursor.createdAt, id: { lt: cursor.id } },
  ];
}

/**
 * Mark a message as read.
 *
 * Returns the receipt to broadcast, or null when nothing changed (the
 * sender cannot mark their own message, or read receipts are off for either person).
 */
export async function markMessageRead(
  prisma: PrismaService,
  receipts: ReadReceiptsService,
  userId: string,
  messageId: string
): Promise<MessageReadResultDto | null> {
  const message = await prisma.message.findUnique({
    where: { id: messageId },
    include: {
      conversation: {
        include: { match: true },
      },
    },
  });

  if (!message) {
    throw new NotFoundException('Message not found');
  }

  // Verify user is participant (and not the sender)
  const match = message.conversation.match;
  if (match.user1Id !== userId && match.user2Id !== userId) {
    throw refusal('You are not a participant in this conversation', NOT_PARTICIPANT);
  }
  await assertConversationOpen(prisma, message.conversation, { allowClosed: true });

  // Only mark as read if not the sender
  if (message.senderId === userId) {
    return null;
  }

  // Compare-and-set: only the call that actually flips unread -> read reports
  // a change, so repeated or concurrent reads never re-notify the sender.
  const { count } = await prisma.message.updateMany({
    where: { id: messageId, isRead: false },
    data: { isRead: true },
  });
  if (count === 0) {
    return null;
  }

  // The row is flipped (the reader's own state), but when either side has read receipts off the
  // sender must learn nothing: no receipt to broadcast (T-121 D4).
  if (!(await receipts.bothOn(userId, message.senderId))) {
    return null;
  }

  return {
    conversationId: message.conversationId,
    messageId,
    readerId: userId,
    senderId: message.senderId,
  };
}
