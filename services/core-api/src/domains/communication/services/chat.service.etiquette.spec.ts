/**
 * Chat Service - T-073 etiquette: yourTurn on the list, close kindly.
 */

import { ConflictException, NotFoundException } from '@nestjs/common';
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
    $queryRaw: jest.fn().mockResolvedValue([]),
    match: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    message: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        ...message(ME, new Date()),
        ...data,
      })),
    },
    datePlan: {
      findMany: jest.fn().mockResolvedValue([{ id: 'plan-1' }]),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    dateCheckIn: { deleteMany: jest.fn().mockResolvedValue({ count: 1 }) },
    dateAvailability: { deleteMany: jest.fn().mockResolvedValue({ count: 2 }) },
  };
  const prisma = {
    match: { findMany: jest.fn() },
    message: {
      findFirst: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        ...message(ME, new Date()),
        ...data,
      })),
    },
    like: { findMany: jest.fn().mockResolvedValue([]) },
    syncSignal: { findMany: jest.fn().mockResolvedValue([]) },
    block: {
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue(null),
    },
    user: {
      findMany: jest.fn().mockResolvedValue([
        { id: ME, accountStatus: 'ACTIVE' },
        { id: OTHER, accountStatus: 'ACTIVE' },
      ]),
    },
    conversation: {
      findUnique: jest.fn(),
      update: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    $transaction: jest.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  return {
    service: new ChatService(
      prisma as never,
      { withPlayback: async (r: unknown) => r, acquire: async () => null } as never,
      { usersWithReceiptsOff: jest.fn().mockResolvedValue(new Set()) } as never
    ),
    prisma,
    tx,
  };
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

  it('100 newer closed chats cannot hide an older active one (active is fetched first)', async () => {
    const { service, prisma } = build();
    const active = listMatch([message(OTHER, new Date('2026-01-01T10:00:00Z'))]);
    prisma.match.findMany.mockImplementation(
      async ({ where, take }: { where: { status: string }; take: number }) =>
        where.status === 'ACTIVE'
          ? [active]
          : Array.from({ length: take }, (_, i) => ({
              ...listMatch([message(OTHER, new Date())]),
              id: `closed-${i}`,
              status: 'UNMATCHED',
              conversation: { ...listMatch([]).conversation, id: `cc-${i}` },
            }))
    );

    const list = await service.getUserConversations(ME, 100);

    expect(list).toHaveLength(100);
    expect(list[0]!.id).toBe(CONV);
    expect(prisma.match.findMany.mock.calls[1]![0].take).toBe(99);
  });

  it('closed chats stay listed for both users: closed + closedAt, never your turn, below active ones', async () => {
    const { service, prisma } = build();
    const goodbyeAt = new Date('2026-11-21T10:00:00Z');
    const closedMatch = {
      ...listMatch([message(OTHER, goodbyeAt)]),
      id: 'match-closed',
      status: 'UNMATCHED',
    };
    closedMatch.conversation.id = 'conv-closed';
    const active = listMatch([message(OTHER, new Date('2026-11-20T10:00:00Z'))]);
    prisma.match.findMany.mockImplementation(async ({ where }: { where: { status: string } }) =>
      where.status === 'ACTIVE' ? [active] : [closedMatch]
    );

    const list = await service.getUserConversations(ME);

    expect(prisma.match.findMany.mock.calls[0]![0].where.status).toBe('ACTIVE');
    expect(prisma.match.findMany.mock.calls[1]![0].where.status).toBe('UNMATCHED');
    expect(list.map((c) => c.id)).toEqual([CONV, 'conv-closed']);
    expect(list[0]).toMatchObject({ closed: false, closedAt: null, yourTurn: true });
    expect(list[1]).toMatchObject({ closed: true, closedAt: goodbyeAt, yourTurn: false });
  });
});

describe('closeConversation', () => {
  const activeConversation = {
    match: { id: 'match-1', user1Id: ME, user2Id: OTHER, status: 'ACTIVE' },
  };

  it('T-071: takes the conversation row lock before the match and the plans (same order as the planner)', async () => {
    const { service, prisma, tx } = build();
    prisma.conversation.findUnique.mockResolvedValue(activeConversation);
    const order: string[] = [];
    tx.$queryRaw.mockImplementation(async () => {
      order.push('lock');
      return [];
    });
    tx.match.updateMany.mockImplementation(async () => {
      order.push('match');
      return { count: 1 };
    });
    tx.datePlan.updateMany.mockImplementation(async () => {
      order.push('plans');
      return { count: 1 };
    });

    await service.closeConversation(ME, CONV);

    expect(order).toEqual(['lock', 'match', 'plans']);
  });

  it('T-071: cancels the open date plan, its check-ins and the shared evenings in the same transaction', async () => {
    const { service, prisma, tx } = build();
    prisma.conversation.findUnique.mockResolvedValue(activeConversation);

    await service.closeConversation(ME, CONV);

    expect(tx.datePlan.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['plan-1'] }, state: { in: ['PROPOSED', 'CONFIRMED'] } },
      data: { state: 'CANCELLED' },
    });
    expect(tx.dateCheckIn.deleteMany).toHaveBeenCalledWith({
      where: { planId: { in: ['plan-1'] } },
    });
    expect(tx.dateAvailability.deleteMany).toHaveBeenCalledWith({
      where: { conversationId: CONV },
    });
  });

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

describe('closed conversations stay readable, not writable', () => {
  const conversationOf = (status: string) => ({
    id: CONV,
    match: { id: 'match-1', user1Id: ME, user2Id: OTHER, status },
  });

  it('history of a closed conversation is readable by both users', async () => {
    const { service, prisma } = build();
    prisma.conversation.findUnique.mockResolvedValue(conversationOf('UNMATCHED'));
    prisma.message.findMany.mockResolvedValue([message(ME, new Date())]);
    await expect(service.getMessages(OTHER, CONV)).resolves.toHaveLength(1);
    await expect(service.getMessages(ME, CONV)).resolves.toHaveLength(1);
  });

  it('a blocked conversation is still refused for reading', async () => {
    const { service, prisma } = build();
    prisma.conversation.findUnique.mockResolvedValue(conversationOf('BLOCKED'));
    await expect(service.getMessages(ME, CONV)).rejects.toMatchObject({ status: 403 });
  });

  it('sending into a closed conversation is 409 CONVERSATION_CLOSED', async () => {
    const { service, prisma } = build();
    prisma.conversation.findUnique.mockResolvedValue(conversationOf('UNMATCHED'));
    const error = await service
      .sendMessage(OTHER, { conversationId: CONV, content: 'hello?' })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConflictException);
    expect((error as ConflictException).getResponse()).toMatchObject({
      code: 'CONVERSATION_CLOSED',
    });
    expect(prisma.message.create).not.toHaveBeenCalled();
  });

  it('a closed conversation can still be joined (read-only room)', async () => {
    const { service, prisma } = build();
    prisma.conversation.findUnique.mockResolvedValue(conversationOf('UNMATCHED'));
    await expect(service.assertCanAccess(OTHER, CONV)).resolves.toBeUndefined();
  });
});

describe('quiet reminder reset on reply', () => {
  const open = { id: CONV, match: { id: 'm', user1Id: ME, user2Id: OTHER, status: 'ACTIVE' } };

  it('clears the marker when the user who owed the reply writes back', async () => {
    const { service, prisma } = build();
    prisma.conversation.findUnique.mockResolvedValue(open);
    prisma.message.findFirst.mockResolvedValue({ senderId: OTHER }); // other is waiting on ME
    await service.sendMessage(ME, { conversationId: CONV, content: 'sorry, here!' });
    expect(prisma.conversation.updateMany).toHaveBeenCalledWith({
      where: { id: CONV, quietReminderSentAt: { not: null } },
      data: { quietReminderSentAt: null },
    });
  });

  it('does not clear it when the waiting person adds another message (same wait)', async () => {
    const { service, prisma } = build();
    prisma.conversation.findUnique.mockResolvedValue(open);
    prisma.message.findFirst.mockResolvedValue({ senderId: OTHER });
    await service.sendMessage(OTHER, { conversationId: CONV, content: 'still there?' });
    expect(prisma.conversation.updateMany).not.toHaveBeenCalled();
  });
});

describe('quiet reminder marker and a failed insert', () => {
  it('keeps the marker when the message insert fails', async () => {
    const { service, prisma } = build();
    prisma.conversation.findUnique.mockResolvedValue({
      id: CONV,
      match: { id: 'm', user1Id: ME, user2Id: OTHER, status: 'ACTIVE' },
    });
    prisma.message.findFirst.mockResolvedValue({ senderId: OTHER });
    prisma.message.create.mockRejectedValue(new Error('db down'));

    await expect(
      service.sendMessage(ME, { conversationId: CONV, content: 'sorry, here!' })
    ).rejects.toThrow('db down');
    expect(prisma.conversation.updateMany).not.toHaveBeenCalled();
  });
});
