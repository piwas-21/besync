import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import {
  assertBothFree,
  assertStillActive,
  cancelOpenForReschedule,
  writeSystemMessage,
} from './date-plan.tx';

describe('assertStillActive', () => {
  const tx = (status?: string) =>
    ({
      conversation: {
        findUnique: jest.fn().mockResolvedValue(status ? { match: { status } } : null),
      },
    }) as never;

  it('passes for an active match', async () => {
    await expect(assertStillActive(tx('ACTIVE'), 'c1')).resolves.toBeUndefined();
  });

  it('answers 409 for a conversation closed kindly', async () => {
    await expect(assertStillActive(tx('UNMATCHED'), 'c1')).rejects.toBeInstanceOf(
      ConflictException
    );
  });

  it('answers 404 for any other state or a missing conversation', async () => {
    await expect(assertStillActive(tx('BLOCKED'), 'c1')).rejects.toBeInstanceOf(NotFoundException);
    await expect(assertStillActive(tx(), 'c1')).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('assertBothFree', () => {
  const day = new Date('2026-12-05T00:00:00.000Z');
  const tx = (rows: { userId: string }[]) =>
    ({ dateAvailability: { findMany: jest.fn().mockResolvedValue(rows) } }) as never;

  it('passes when both users marked the day', async () => {
    await expect(
      assertBothFree(tx([{ userId: 'a' }, { userId: 'b' }]), 'c1', day, ['a', 'b'])
    ).resolves.toBeUndefined();
  });

  it('refuses when only one of them is free', async () => {
    await expect(
      assertBothFree(tx([{ userId: 'a' }]), 'c1', day, ['a', 'b'])
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('cancelOpenForReschedule', () => {
  it('cancels open plans and drops their check-ins', async () => {
    const tx = {
      datePlan: {
        findMany: jest.fn().mockResolvedValue([{ id: 'p1' }, { id: 'p2' }]),
        updateMany: jest.fn().mockResolvedValue({ count: 2 }),
      },
      dateCheckIn: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }) },
    };
    await cancelOpenForReschedule(tx as never, 'c1', 'u1');
    expect(tx.datePlan.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['p1', 'p2'] } },
      data: { state: 'CANCELLED', cancelReasonKey: 'reschedule', cancelledBy: 'u1' },
    });
    expect(tx.dateCheckIn.deleteMany).toHaveBeenCalledWith({
      where: { planId: { in: ['p1', 'p2'] } },
    });
  });

  it('does nothing when no plan is open', async () => {
    const tx = {
      datePlan: { findMany: jest.fn().mockResolvedValue([]), updateMany: jest.fn() },
      dateCheckIn: { deleteMany: jest.fn() },
    };
    await cancelOpenForReschedule(tx as never, 'c1', 'u1');
    expect(tx.datePlan.updateMany).not.toHaveBeenCalled();
    expect(tx.dateCheckIn.deleteMany).not.toHaveBeenCalled();
  });
});

describe('writeSystemMessage', () => {
  it('stores the message with an expiry and touches the conversation', async () => {
    const created = { id: 'm1' };
    const tx = {
      message: { create: jest.fn().mockResolvedValue(created) },
      conversation: { update: jest.fn().mockResolvedValue({}) },
    };
    const result = await writeSystemMessage(tx as never, {
      conversationId: 'c1',
      senderId: 'u1',
      key: 'date_cancelled',
      planId: 'p1',
      content: 'bye',
      reason: 'reschedule',
    });
    expect(result).toBe(created);
    const data = tx.message.create.mock.calls[0][0].data;
    expect(data).toMatchObject({
      conversationId: 'c1',
      systemKey: 'date_cancelled',
      systemRef: 'p1',
      systemReason: 'reschedule',
    });
    expect(data.expiresAt.getTime()).toBeGreaterThan(Date.now());
    expect(tx.conversation.update).toHaveBeenCalledWith({
      where: { id: 'c1' },
      data: { updatedAt: expect.any(Date) },
    });
  });
});
