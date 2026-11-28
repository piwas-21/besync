/**
 * Chat Service - T-073 etiquette: yourTurn on the list, close kindly.
 */

import { NotFoundException } from '@nestjs/common';
import { ChatService } from './chat.service';
import { CLOSE_MESSAGES } from '../dto';

const ME = 'user-1';
const OTHER = 'user-2';
const CONV = 'conv-1';

function message(senderId: string, createdAt: Date) {
  return {
    id: 'm1',
    conversationId: CONV,
    senderId,
    content: 'hi',
    isVoiceNote: false,
    isRead: false,
    createdAt,
    expiresAt: new Date(),
    systemKey: null,
  };
}

function listMatch(messages: ReturnType<typeof message>[]) {
  return {
    id: 'match-1',
    user1Id: ME,
    user2Id: OTHER,
    status: 'ACTIVE',
    conversation: {
      id: CONV,
      createdAt: new Date(),
      updatedAt: new Date(),
      messages,
    },
    user1: { id: ME, profile: null },
    user2: { id: OTHER, profile: null },
  };
}

function build() {
  const tx = {
    match: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    message: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        ...message(ME, new Date()),
        ...data,
      })),
    },
  };
  const prisma = {
    match: { findMany: jest.fn() },
    like: { findMany: jest.fn().mockResolvedValue([]) },
    block: { findMany: jest.fn().mockResolvedValue([]) },
    conversation: { findUnique: jest.fn() },
    $transaction: jest.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  return { service: new ChatService(prisma as never), prisma, tx };
}

describe('getUserConversations: yourTurn / lastMessageAt', () => {
  it("no messages: nobody's turn, lastMessageAt null", async () => {
    const { service, prisma } = build();
    prisma.match.findMany.mockResolvedValue([listMatch([])]);
    const [c] = await service.getUserConversations(ME);
    expect(c!.yourTurn).toBe(false);
    expect(c!.lastMessageAt).toBeNull();
  });

  it('last message by me: not my turn', async () => {
    const { service, prisma } = build();
    const at = new Date('2026-11-20T10:00:00Z');
    prisma.match.findMany.mockResolvedValue([listMatch([message(ME, at)])]);
    const [c] = await service.getUserConversations(ME);
    expect(c!.yourTurn).toBe(false);
    expect(c!.lastMessageAt).toEqual(at);
  });

  it('last message by the other: my turn, and theirs is not', async () => {
    const { service, prisma } = build();
    const at = new Date('2026-11-20T10:00:00Z');
    prisma.match.findMany.mockResolvedValue([listMatch([message(OTHER, at)])]);
    const [mine] = await service.getUserConversations(ME);
    expect(mine!.yourTurn).toBe(true);
    const [theirs] = await service.getUserConversations(OTHER);
    expect(theirs!.yourTurn).toBe(false);
  });

  it('blocked peers are not listed at all (so never your turn)', async () => {
    const { service, prisma } = build();
    prisma.match.findMany.mockResolvedValue([listMatch([message(OTHER, new Date())])]);
    prisma.block.findMany.mockResolvedValue([{ blockerUserId: ME, blockedUserId: OTHER }]);
    await expect(service.getUserConversations(ME)).resolves.toEqual([]);
  });

  it('only ACTIVE matches are queried (a closed conversation drops out)', async () => {
    const { service, prisma } = build();
    prisma.match.findMany.mockResolvedValue([]);
    await service.getUserConversations(ME);
    expect(prisma.match.findMany.mock.calls[0]![0].where.status).toBe('ACTIVE');
  });
});

describe('closeConversation', () => {
  const activeConversation = {
    match: { id: 'match-1', user1Id: ME, user2Id: OTHER, status: 'ACTIVE' },
  };

  it('stores the fixed message with its key, unmatches, and names the recipient', async () => {
    const { service, prisma, tx } = build();
    prisma.conversation.findUnique.mockResolvedValue(activeConversation);

    const result = await service.closeConversation(ME, CONV);

    expect(tx.match.updateMany).toHaveBeenCalledWith({
      where: { id: 'match-1', status: 'ACTIVE' },
      data: { status: 'UNMATCHED' },
    });
    const data = tx.message.create.mock.calls[0]![0].data;
    expect(data).toMatchObject({
      conversationId: CONV,
      senderId: ME,
      systemKey: 'thanks_not_a_match',
      content: CLOSE_MESSAGES.thanks_not_a_match,
    });
    expect(result).toMatchObject({
      conversationId: CONV,
      closedBy: ME,
      recipientId: OTHER,
      message: { systemKey: 'thanks_not_a_match' },
    });
  });

  it.each(['not_ready', 'met_someone'] as const)('uses the %s key', async (key) => {
    const { service, prisma, tx } = build();
    prisma.conversation.findUnique.mockResolvedValue(activeConversation);
    await service.closeConversation(OTHER, CONV, key);
    expect(tx.message.create.mock.calls[0]![0].data).toMatchObject({
      senderId: OTHER,
      systemKey: key,
      content: CLOSE_MESSAGES[key],
    });
  });

  it('unknown conversation: 404', async () => {
    const { service, prisma } = build();
    prisma.conversation.findUnique.mockResolvedValue(null);
    await expect(service.closeConversation(ME, CONV)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('foreign conversation: 404 (no existence leak), nothing written', async () => {
    const { service, prisma } = build();
    prisma.conversation.findUnique.mockResolvedValue(activeConversation);
    await expect(service.closeConversation('stranger', CONV)).rejects.toBeInstanceOf(
      NotFoundException
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('already closed (idempotency): second close is 404 and writes no message', async () => {
    const { service, prisma, tx } = build();
    prisma.conversation.findUnique.mockResolvedValue({
      match: { ...activeConversation.match, status: 'UNMATCHED' },
    });
    tx.match.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.closeConversation(ME, CONV)).rejects.toBeInstanceOf(NotFoundException);
    expect(tx.message.create).not.toHaveBeenCalled();
  });
});
