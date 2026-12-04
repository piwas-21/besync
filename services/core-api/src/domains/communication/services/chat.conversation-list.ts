/**
 * The conversation list of a user, built from the match query helpers.
 *
 * @module Communication/Chat
 */

import type { Logger } from '@nestjs/common';
import type { PrismaService } from '../../../common/prisma/prisma.service';
import type { Message } from '../../../../prisma/generated/prisma/client';
import type { ConversationResponseDto, MessageResponseDto } from '../dto';
import type { ReadReceiptsService } from './read-receipts.service';
import { isYourTurn } from './your-turn.service';
import {
  fetchConversationMatches,
  findAcceptedSignals,
  findBlockedPeerIds,
  findNoteLikes,
  resolveOpeningContexts,
  toParticipant,
} from './conversation-list.queries';

export interface ConversationListDeps {
  prisma: PrismaService;
  receipts: ReadReceiptsService;
  logger: Logger;
  toViewerResponse: (
    message: Message,
    viewerId: string,
    receiptsOn: boolean
  ) => Promise<MessageResponseDto>;
}

type ListMatch = Awaited<ReturnType<typeof fetchConversationMatches>>[number];

/** Closed chats below the active ones; the updatedAt order is kept inside each group. */
function buildItems(
  visible: ListMatch[],
  userId: string,
  lastMessages: Map<string, MessageResponseDto>,
  openingContexts: Awaited<ReturnType<typeof resolveOpeningContexts>>
): ConversationResponseDto[] {
  const items = visible.map((match, index) => {
    const conv = match.conversation!;
    const lastMessage = conv.messages[0];
    const closed = match.status === 'UNMATCHED';
    const openingContext = openingContexts[index];

    return {
      id: conv.id,
      matchId: match.id,
      participants: [toParticipant(match.user1), toParticipant(match.user2)].sort(
        (a, b) => Number(b.id === userId) - Number(a.id === userId)
      ),
      lastMessage: lastMessage ? lastMessages.get(lastMessage.id) : undefined,
      unreadCount: 0, // Would calculate in real implementation
      createdAt: conv.createdAt,
      updatedAt: conv.updatedAt,
      closed,
      closedAt: closed ? (lastMessage?.createdAt ?? conv.updatedAt) : null,
      // A closed chat never waits on anybody
      yourTurn: !closed && isYourTurn(lastMessage?.senderId, userId),
      lastMessageAt: lastMessage?.createdAt ?? null,
      ...(openingContext ? { openingContext } : {}),
    };
  });

  return [...items.filter((c) => !c.closed), ...items.filter((c) => c.closed)];
}

/**
 * Only ACTIVE matches where both accounts are ACTIVE and neither user has
 * blocked the other. `participants` holds both users as
 * `{ id, name, photoUrl }`; email addresses are never exposed.
 */
export async function listUserConversations(
  deps: ConversationListDeps,
  userId: string,
  limit: number
): Promise<ConversationResponseDto[]> {
  const { prisma, receipts, logger } = deps;
  const [matches, blockedIds] = await Promise.all([
    fetchConversationMatches(prisma, userId, limit),
    findBlockedPeerIds(prisma, userId),
  ]);

  if (matches.length >= limit) {
    // The list was cut at the limit; no paging yet (decision 2026-11-28). No user id in the log.
    logger.warn(
      `getUserConversations hit its limit (${limit}); the conversation list may be truncated`
    );
  }

  const visible = matches
    .filter((m) => m.conversation)
    .filter((m) => !blockedIds.has(m.user1Id === userId ? m.user2Id : m.user1Id));

  // T-070: the note of the like that led to the match is the conversation's opening context.
  const noteLikes = await findNoteLikes(prisma, visible);

  const peerOf = (m: { user1Id: string; user2Id: string }) =>
    m.user1Id === userId ? m.user2Id : m.user1Id;
  const receiptsOff = await receipts.usersWithReceiptsOff([userId, ...visible.map(peerOf)]);
  const lastMessages = new Map(
    await Promise.all(
      visible.flatMap((m) => {
        const last = m.conversation!.messages[0];
        if (!last) return [];
        const receiptsOn = !receiptsOff.has(userId) && !receiptsOff.has(peerOf(m));
        return [
          deps
            .toViewerResponse(last, userId, receiptsOn)
            .then((response) => [last.id, response] as const),
        ];
      })
    )
  );

  // T-225: an accepted Sync Signal is what made the match, so it wins over likes.
  const acceptedSignals = await findAcceptedSignals(prisma, visible);
  const openingContexts = await resolveOpeningContexts(prisma, visible, noteLikes, acceptedSignals);

  return buildItems(visible, userId, lastMessages, openingContexts);
}
