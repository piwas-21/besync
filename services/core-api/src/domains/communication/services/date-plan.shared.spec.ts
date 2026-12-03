import { ConflictException } from '@nestjs/common';
import { conflict, toDatePlanChange, toDatePlanView } from './date-plan.shared';

const plan = {
  id: 'p1',
  conversationId: 'c1',
  proposerId: 'u1',
  state: 'PROPOSED',
  date: new Date('2026-12-05T00:00:00.000Z'),
  time: '19:30',
  startsAt: new Date('2026-12-05T18:30:00.000Z'),
  place: 'Cafe',
  note: null,
  cancelReasonKey: null,
  cancelledBy: null,
  createdAt: new Date('2026-12-01T10:00:00.000Z'),
  updatedAt: new Date('2026-12-01T10:00:00.000Z'),
} as never;

describe('conflict', () => {
  it('builds a 409 with the code', () => {
    const error = conflict('closed', 'CODE');
    expect(error).toBeInstanceOf(ConflictException);
    expect(error.getResponse()).toEqual({
      statusCode: 409,
      error: 'Conflict',
      message: 'closed',
      code: 'CODE',
    });
  });
});

describe('toDatePlanView', () => {
  it('leaves the check-in out unless asked', () => {
    const view = toDatePlanView(plan, false);
    expect(view).not.toHaveProperty('checkIn');
    expect(view).toMatchObject({ id: 'p1', proposedBy: 'u1', date: '2026-12-05', note: null });
  });

  it('adds only the own check-in, or null when there is none', () => {
    expect(toDatePlanView(plan, true).checkIn).toBeNull();
    const withCheckIn = {
      ...(plan as object),
      checkIns: [{ at: new Date('2026-12-05T19:00:00.000Z'), sentAt: null }],
    } as never;
    expect(toDatePlanView(withCheckIn, true).checkIn).toEqual({
      at: '2026-12-05T19:00:00.000Z',
      sent: false,
    });
  });
});

describe('toDatePlanChange', () => {
  it('names both participants and the actor, without a check-in', () => {
    const message = {
      id: 'm1',
      conversationId: 'c1',
      senderId: 'u1',
      content: 'hi',
      isVoiceNote: false,
      voiceKey: null,
      voiceDurationSec: null,
      createdAt: new Date(),
      expiresAt: new Date(),
      readAt: null,
      systemKey: null,
      systemRef: null,
      systemReason: null,
    } as never;
    const change = toDatePlanChange(plan, message, 'u1', 'u2');
    expect(change.participantIds).toEqual(['u1', 'u2']);
    expect(change.actorId).toBe('u1');
    expect(change.plan).not.toHaveProperty('checkIn');
  });
});
