import { ConflictException } from '@nestjs/common';
import { DATE_SYSTEM_KEYS } from '../dto';
import { answerPlan, cancelPlan } from './date-plan.transitions';

function txWith(count: number) {
  const plan = { id: 'p1' };
  return {
    $queryRaw: jest.fn().mockResolvedValue([]),
    datePlan: {
      updateMany: jest.fn().mockResolvedValue({ count }),
      findUniqueOrThrow: jest.fn().mockResolvedValue(plan),
    },
    dateAvailability: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }) },
    dateCheckIn: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }) },
    message: { create: jest.fn().mockResolvedValue({ id: 'm1' }) },
    conversation: { update: jest.fn().mockResolvedValue({}) },
  };
}

describe('answerPlan', () => {
  it('confirming clears the evenings and writes the confirmed message', async () => {
    const tx = txWith(1);
    const result = await answerPlan(tx as never, {
      userId: 'u2',
      conversationId: 'c1',
      planId: 'p1',
      next: 'CONFIRMED',
    });
    expect(tx.datePlan.updateMany).toHaveBeenCalledWith({
      where: { id: 'p1', conversationId: 'c1', state: 'PROPOSED' },
      data: { state: 'CONFIRMED' },
    });
    expect(tx.dateAvailability.deleteMany).toHaveBeenCalledWith({
      where: { conversationId: 'c1' },
    });
    expect(tx.message.create.mock.calls[0][0].data.systemKey).toBe(DATE_SYSTEM_KEYS.confirmed);
    expect(result).toEqual({ plan: { id: 'p1' }, message: { id: 'm1' } });
  });

  it('declining keeps the evenings', async () => {
    const tx = txWith(1);
    await answerPlan(tx as never, {
      userId: 'u2',
      conversationId: 'c1',
      planId: 'p1',
      next: 'DECLINED',
    });
    expect(tx.dateAvailability.deleteMany).not.toHaveBeenCalled();
    expect(tx.message.create.mock.calls[0][0].data.systemKey).toBe(DATE_SYSTEM_KEYS.declined);
  });

  it('answers 409 when the proposal is no longer open, writing nothing', async () => {
    const tx = txWith(0);
    await expect(
      answerPlan(tx as never, {
        userId: 'u2',
        conversationId: 'c1',
        planId: 'p1',
        next: 'CONFIRMED',
      })
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.message.create).not.toHaveBeenCalled();
  });
});

describe('cancelPlan', () => {
  it('cancels with the reason, drops check-ins and writes the cancelled message', async () => {
    const tx = txWith(1);
    await cancelPlan(tx as never, {
      userId: 'u1',
      conversationId: 'c1',
      planId: 'p1',
      reasonKey: 'something_came_up',
    });
    expect(tx.datePlan.updateMany.mock.calls[0][0].data).toEqual({
      state: 'CANCELLED',
      cancelReasonKey: 'something_came_up',
      cancelledBy: 'u1',
    });
    expect(tx.dateCheckIn.deleteMany).toHaveBeenCalledWith({ where: { planId: 'p1' } });
    const data = tx.message.create.mock.calls[0][0].data;
    expect(data.systemKey).toBe(DATE_SYSTEM_KEYS.cancelled);
    expect(data.systemReason).toBe('something_came_up');
  });

  it('answers 409 when the plan is already closed', async () => {
    const tx = txWith(0);
    await expect(
      cancelPlan(tx as never, { userId: 'u1', conversationId: 'c1', planId: 'p1' })
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.dateCheckIn.deleteMany).not.toHaveBeenCalled();
  });
});
