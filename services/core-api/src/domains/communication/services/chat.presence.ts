/**
 * Presence peers and the quiet-reminder reset, background helpers of the chat service.
 *
 * @module Communication/Chat
 */

import type { Logger } from '@nestjs/common';
import type { PrismaService } from '../../../common/prisma/prisma.service';
import { findBlockedPeerIds } from './conversation-list.queries';
import { PRESENCE_PEER_LIMIT } from './chat.shared';

/**
 * Users who may be shown this user's presence: the other side of every
 * ACTIVE match whose account is ACTIVE, with no block in either direction.
 */
export async function findPresencePeerIds(prisma: PrismaService, userId: string) {
  const activeUser = { accountStatus: 'ACTIVE' as const, deletedAt: null };
  const [matches, blockedIds] = await Promise.all([
    prisma.match.findMany({
      where: {
        OR: [
          { user1Id: userId, user2: activeUser },
          { user2Id: userId, user1: activeUser },
        ],
        status: 'ACTIVE',
      },
      select: { user1Id: true, user2Id: true },
      orderBy: [{ matchedAt: 'desc' }, { id: 'desc' }],
      take: PRESENCE_PEER_LIMIT,
    }),
    findBlockedPeerIds(prisma, userId),
  ]);

  return matches
    .map((m) => (m.user1Id === userId ? m.user2Id : m.user1Id))
    .filter((peerId) => !blockedIds.has(peerId));
}

/**
 * Called after the new message is stored. A reminded user who writes back ends the wait: clear the marker so a later wait can be
 * reminded again. Only when the sender was the one who owed the reply (the latest message is
 * from the other person); the waiting person adding messages does not reset it. Best effort.
 */
export async function resetQuietReminderIfOwed(
  prisma: PrismaService,
  logger: Logger,
  conversationId: string,
  senderId: string,
  newMessageId: string
): Promise<void> {
  try {
    const last = await prisma.message.findFirst({
      where: { conversationId, id: { not: newMessageId } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { senderId: true },
    });
    if (last && last.senderId !== senderId) {
      await prisma.conversation.updateMany({
        where: { id: conversationId, quietReminderSentAt: { not: null } },
        data: { quietReminderSentAt: null },
      });
    }
  } catch (error) {
    logger.warn(`Quiet reminder reset failed: ${(error as Error)?.name ?? 'error'}`);
  }
}
