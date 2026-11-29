/**
 * DatePlanService (T-071): availability and overlap, propose / answer / cancel, check-in, block.
 */

import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { ForbiddenException } from '@nestjs/common';
import { SlidingWindowService } from '../../../common/redis/sliding-window.service';
import { createMockRedisService } from '../../../common/redis/testing/mock-redis';
import {
  AVAILABILITY_CHANGE_LIMIT,
  CHECK_IN_WINDOW_MS,
  DATE_NOT_IN_OVERLAP,
  DATE_PLAN_NOT_CONFIRMED,
  DATE_PLAN_NOT_OPEN,
  DatePlanService,
  ONLY_OTHER_CAN_ANSWER,
} from './date-plan.service';
import { AvailabilityDateCap } from '../date-planner/availability-date-cap.service';
import { CONVERSATION_CLOSED } from './chat.service';
import {
  CONV,
  ME,
  NOW,
  OTHER,
  STRANGER,
  createPlannerHarness,
  day,
  planRow,
} from './date-plan.test-harness';

function build(options: Parameters<typeof createPlannerHarness>[0] = {}) {
  const harness = createPlannerHarness(options);
  const safetyEvents = { onUserBlocked: jest.fn() };
  const redis = createMockRedisService();
  const windows = new SlidingWindowService(redis);
  const dateCap = new AvailabilityDateCap(redis);
  const service = new DatePlanService(
    harness.prisma as never,
    safetyEvents as never,
    windows,
    dateCap
  );
  return { ...harness, service, safetyEvents, windows, dateCap, redis };
}

const free = (h: ReturnType<typeof build>, userId: string, ...days: string[]) =>
  days.forEach((d) => h.availability.add({ conversationId: CONV, userId, date: day(d) }));

async function codeOf(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return (error as { getResponse?: () => { code?: string } }).getResponse?.().code;
  }
  throw new Error('expected a rejection');
}

describe('availability', () => {
  it('replaces my set and returns only my dates and the overlap', async () => {
    const h = build();
    free(h, ME, '2026-12-05');
    free(h, OTHER, '2026-12-06', '2026-12-07', '2026-12-09');

    const result = await h.service.setAvailability(ME, CONV, ['2026-12-08', '2026-12-06'], NOW);

    expect(result).toEqual({ myDates: ['2026-12-06', '2026-12-08'], overlap: ['2026-12-06'] });
    expect(h.availability.rows.filter((r) => r.userId === ME)).toHaveLength(2);
  });

  it('never returns the other persons full set (also not through GET)', async () => {
    const h = build();
    free(h, ME, '2026-12-06');
    free(h, OTHER, '2026-12-06', '2026-12-07', '2026-12-09', '2026-12-12');

    const viaGet = await h.service.getAvailability(ME, CONV, NOW);
    const text = JSON.stringify(viaGet);

    expect(viaGet).toEqual({ myDates: ['2026-12-06'], overlap: ['2026-12-06'] });
    for (const hidden of ['2026-12-07', '2026-12-09', '2026-12-12']) {
      expect(text).not.toContain(hidden);
    }
    expect(Object.keys(viaGet).sort()).toEqual(['myDates', 'overlap']);
  });

  it('has no overlap while the other person has not chosen', async () => {
    const h = build();
    expect(await h.service.setAvailability(ME, CONV, ['2026-12-06'], NOW)).toEqual({
      myDates: ['2026-12-06'],
      overlap: [],
    });
  });

  it('accepts today and today + 14, rejects yesterday and today + 15', async () => {
    const h = build();
    await expect(
      h.service.setAvailability(ME, CONV, ['2026-12-05', '2026-12-19'], NOW)
    ).resolves.toMatchObject({ myDates: ['2026-12-05', '2026-12-19'] });
    await expect(h.service.setAvailability(ME, CONV, ['2026-12-04'], NOW)).rejects.toThrow(
      BadRequestException
    );
    await expect(h.service.setAvailability(ME, CONV, ['2026-12-20'], NOW)).rejects.toThrow(
      BadRequestException
    );
  });

  it('counts days in Europe/Amsterdam: at 00:30 local the next day is today', async () => {
    const h = build();
    const justPastMidnight = new Date('2026-12-05T23:30:00Z'); // 2026-12-06 00:30 in Amsterdam
    await expect(
      h.service.setAvailability(ME, CONV, ['2026-12-05'], justPastMidnight)
    ).rejects.toThrow(BadRequestException);
    await expect(
      h.service.setAvailability(ME, CONV, ['2026-12-06', '2026-12-20'], justPastMidnight)
    ).resolves.toMatchObject({ myDates: ['2026-12-06', '2026-12-20'] });
  });

  it('rejects impossible days and duplicates, and keeps the old set when it does', async () => {
    const h = build();
    free(h, ME, '2026-12-06');
    await expect(h.service.setAvailability(ME, CONV, ['2026-02-30'], NOW)).rejects.toThrow(
      BadRequestException
    );
    await expect(
      h.service.setAvailability(ME, CONV, ['2026-12-07', '2026-12-07'], NOW)
    ).rejects.toThrow(BadRequestException);
    expect(h.availability.rows).toHaveLength(1);
  });
});

describe('availability change limit', () => {
  it('allows 3 changes per user and conversation per Amsterdam day, then 429', async () => {
    const h = build();
    for (const d of ['2026-12-06', '2026-12-07', '2026-12-08']) {
      await h.service.setAvailability(ME, CONV, [d], NOW);
    }
    const error = await h.service.setAvailability(ME, CONV, ['2026-12-09'], NOW).catch((e) => e);
    expect(error.getStatus()).toBe(429);
    expect(error.getResponse()).toMatchObject({ code: AVAILABILITY_CHANGE_LIMIT });
    expect(h.availability.rows.map((r) => (r.date as Date).toISOString().slice(0, 10))).toEqual([
      '2026-12-08',
    ]);
    // the other person has their own allowance
    await expect(
      h.service.setAvailability(OTHER, CONV, ['2026-12-06'], NOW)
    ).resolves.toBeDefined();
  });

  it('starts over on the next Amsterdam day', async () => {
    const h = build();
    for (const d of ['2026-12-06', '2026-12-07', '2026-12-08']) {
      await h.service.setAvailability(ME, CONV, [d], NOW);
    }
    const nextDay = new Date('2026-12-05T23:30:00Z'); // 2026-12-06 00:30 in Amsterdam
    await expect(
      h.service.setAvailability(ME, CONV, ['2026-12-09'], nextDay)
    ).resolves.toBeDefined();
  });

  it('does not count rejected input, and gives the slot back when the write fails', async () => {
    const h = build();
    for (let i = 0; i < 5; i++) {
      await expect(h.service.setAvailability(ME, CONV, ['2026-02-30'], NOW)).rejects.toThrow(
        BadRequestException
      );
    }
    h.prisma.$transaction.mockRejectedValueOnce(new Error('db down'));
    await expect(h.service.setAvailability(ME, CONV, ['2026-12-06'], NOW)).rejects.toThrow(
      'db down'
    );
    for (const d of ['2026-12-06', '2026-12-07', '2026-12-08']) {
      await expect(h.service.setAvailability(ME, CONV, [d], NOW)).resolves.toBeDefined();
    }
  });

  it('is safe against parallel replaces: duplicates are skipped, not a 500', async () => {
    const h = build();
    await h.service.setAvailability(ME, CONV, ['2026-12-06'], NOW);
    expect(h.prisma.dateAvailability.createMany).toHaveBeenCalledWith(
      expect.objectContaining({ skipDuplicates: true })
    );
  });
});

describe('lock order', () => {
  it('propose, accept, decline and cancel lock the conversation row before touching a plan', async () => {
    const h = build();
    free(h, ME, '2026-12-06');
    free(h, OTHER, '2026-12-06');
    const order: string[] = [];
    h.prisma.$queryRaw.mockImplementation(async () => {
      order.push('lock');
      return [];
    });
    for (const method of ['updateMany', 'create'] as const) {
      const original = h.prisma.datePlan[method] as jest.Mock;
      const impl = original.getMockImplementation()!;
      original.mockImplementation(async (arg: never) => {
        order.push('plan');
        return impl(arg);
      });
    }

    const proposed = await h.service.propose(
      ME,
      CONV,
      { date: '2026-12-06', time: '19:30', place: 'Cafe' },
      NOW
    );
    await h.service.accept(OTHER, CONV, proposed.plan.id);
    await h.service.cancel(ME, CONV, proposed.plan.id);
    const second = h.plans.add(planRow({ proposerId: ME }));
    await h.service.decline(OTHER, CONV, second.id as string);

    // Each transaction starts with exactly one lock, followed by its plan writes
    expect(order.filter((o) => o === 'lock')).toHaveLength(4);
    expect(order[0]).toBe('lock');
    const starts = order.flatMap((o, i) => (o === 'lock' ? [i] : []));
    for (const start of starts) expect(order[start + 1]).toBe('plan');
  });
});

describe('conversation access', () => {
  it.each([
    ['a stranger', STRANGER],
    ['the wrong conversation id (unknown)', ME],
  ])('answers 404 for %s', async (_label, userId) => {
    const h = build();
    const conversationId = userId === ME ? '99999999-9999-4999-8999-999999999999' : CONV;
    await expect(h.service.getAvailability(userId, conversationId, NOW)).rejects.toThrow(
      NotFoundException
    );
    await expect(h.service.getCurrentPlan(userId, conversationId, NOW)).rejects.toThrow(
      NotFoundException
    );
  });

  it('answers 404 when the pair is blocked, the match is BLOCKED or an account is not active', async () => {
    for (const options of [
      { blocked: true },
      { status: 'BLOCKED' },
      { accountStatus: 'SUSPENDED' },
    ]) {
      const h = build(options);
      await expect(h.service.getAvailability(ME, CONV, NOW)).rejects.toThrow(NotFoundException);
    }
  });

  it('answers 409 CONVERSATION_CLOSED for a conversation closed kindly', async () => {
    const h = build({ status: 'UNMATCHED' });
    const error = await h.service.getAvailability(ME, CONV, NOW).catch((e) => e);
    expect(error).toBeInstanceOf(ConflictException);
    expect(error.getResponse()).toMatchObject({ code: CONVERSATION_CLOSED });
    await expect(h.service.getCurrentPlan(ME, CONV, NOW)).rejects.toBeInstanceOf(ConflictException);
  });
});

describe('propose', () => {
  const dto = { date: '2026-12-06', time: '19:30', place: 'Cafe Zuid' };

  it('refuses a day outside the overlap with DATE_NOT_IN_OVERLAP', async () => {
    const h = build();
    free(h, ME, '2026-12-06', '2026-12-07');
    free(h, OTHER, '2026-12-07');
    expect(await codeOf(h.service.propose(ME, CONV, dto, NOW))).toBe(DATE_NOT_IN_OVERLAP);
    expect(h.plans.rows).toHaveLength(0);
  });

  it('still proposes between matched users when one has a paused profile (T-075)', async () => {
    const h = build();
    free(h, ME, '2026-12-06');
    free(h, OTHER, '2026-12-06');
    const findMany = h.prisma.user.findMany as jest.Mock;
    findMany.mockResolvedValue([
      { id: ME, accountStatus: 'ACTIVE', profilePausedAt: new Date() },
      { id: OTHER, accountStatus: 'ACTIVE', profilePausedAt: null },
    ]);

    const change = await h.service.propose(ME, CONV, dto, NOW);

    expect(change.plan).toMatchObject({ state: 'PROPOSED', proposedBy: ME });
    expect(findMany.mock.calls[0][0].select).toEqual({
      id: true,
      accountStatus: true,
    });
  });

  it('creates a PROPOSED plan with the Amsterdam start and a date_proposed system message', async () => {
    const h = build();
    free(h, ME, '2026-12-06');
    free(h, OTHER, '2026-12-06');

    const change = await h.service.propose(ME, CONV, { ...dto, note: 'Bring an umbrella' }, NOW);

    expect(change.plan).toMatchObject({
      state: 'PROPOSED',
      proposedBy: ME,
      date: '2026-12-06',
      time: '19:30',
      startsAt: '2026-12-06T18:30:00.000Z',
      place: 'Cafe Zuid',
      note: 'Bring an umbrella',
    });
    expect(change.plan).not.toHaveProperty('checkIn');
    expect(change.message).toMatchObject({
      senderId: ME,
      systemKey: 'date_proposed',
      systemRef: change.plan.id,
      systemReason: null,
    });
    expect(change.participantIds).toEqual([ME, OTHER]);
    expect(h.prisma.conversation.update).toHaveBeenCalled();
  });

  it('keeps exactly one open plan: a new proposal replaces the old one and its check-ins', async () => {
    const h = build();
    free(h, ME, '2026-12-06', '2026-12-07');
    free(h, OTHER, '2026-12-06', '2026-12-07');
    const first = h.plans.add(planRow({ state: 'CONFIRMED', proposerId: OTHER }));
    h.checkIns.add({ planId: first.id, userId: ME, at: new Date(), sentAt: null });

    const change = await h.service.propose(ME, CONV, { ...dto, date: '2026-12-07' }, NOW);

    expect(first).toMatchObject({ state: 'CANCELLED', cancelReasonKey: 'reschedule' });
    expect(h.checkIns.rows).toHaveLength(0);
    expect(
      h.plans.rows.filter((r) => ['PROPOSED', 'CONFIRMED'].includes(r.state as string))
    ).toEqual([expect.objectContaining({ id: change.plan.id })]);
  });

  it('re-reads the match under the lock: closed meanwhile is 409, blocked meanwhile is 404', async () => {
    for (const [status, expected] of [
      ['UNMATCHED', ConflictException],
      ['BLOCKED', NotFoundException],
    ] as const) {
      const h = build();
      free(h, ME, '2026-12-06');
      free(h, OTHER, '2026-12-06');
      // the first read (before the lock) still saw ACTIVE; the close or block commits after it
      h.prisma.conversation.findUnique.mockImplementationOnce(async () => ({
        match: { user1Id: ME, user2Id: OTHER, status: 'ACTIVE' },
      }));
      h.prisma.conversation.findUnique.mockImplementationOnce(async () => ({
        match: { user1Id: ME, user2Id: OTHER, status },
      }));
      await expect(h.service.propose(ME, CONV, dto, NOW)).rejects.toBeInstanceOf(expected);
      expect(h.plans.rows).toHaveLength(0);
      expect(h.messages.rows).toHaveLength(0);
    }
  });

  it('serialises on the conversation row', async () => {
    const h = build();
    free(h, ME, '2026-12-06');
    free(h, OTHER, '2026-12-06');
    await h.service.propose(ME, CONV, dto, NOW);
    expect(h.prisma.$queryRaw).toHaveBeenCalledTimes(1);
  });

  it('rejects past days, times already gone today, days beyond the window and bad shapes', async () => {
    const h = build();
    free(h, ME, '2026-12-05');
    free(h, OTHER, '2026-12-05');
    const bad = [
      { ...dto, date: '2026-12-04' },
      { ...dto, date: '2026-12-05', time: '10:00' }, // 11:00 in Amsterdam now
      { ...dto, date: '2026-12-20' },
      { ...dto, date: '2026-02-30' },
      { ...dto, time: '25:00' },
    ];
    for (const body of bad) {
      await expect(h.service.propose(ME, CONV, body, NOW)).rejects.toThrow(BadRequestException);
    }
    expect(h.plans.rows).toHaveLength(0);
  });

  it('allows a time later today', async () => {
    const h = build();
    free(h, ME, '2026-12-05');
    free(h, OTHER, '2026-12-05');
    const change = await h.service.propose(ME, CONV, { ...dto, date: '2026-12-05' }, NOW);
    expect(change.plan.startsAt).toBe('2026-12-05T18:30:00.000Z');
  });
});

describe('accept / decline', () => {
  const setup = () => {
    const h = build();
    free(h, ME, '2026-12-06');
    free(h, OTHER, '2026-12-06');
    const plan = h.plans.add(planRow({ proposerId: ME }));
    return { h, plan };
  };

  it('only the other person can accept: the proposer gets 403', async () => {
    const { h, plan } = setup();
    expect(await codeOf(h.service.accept(ME, CONV, plan.id as string))).toBe(ONLY_OTHER_CAN_ANSWER);
    await expect(h.service.decline(ME, CONV, plan.id as string)).rejects.toThrow(
      ForbiddenException
    );
    expect(plan.state).toBe('PROPOSED');
  });

  it('a stranger gets 404 and an unknown plan 404', async () => {
    const { h, plan } = setup();
    await expect(h.service.accept(STRANGER, CONV, plan.id as string)).rejects.toThrow(
      NotFoundException
    );
    await expect(h.service.accept(OTHER, CONV, 'plan-unknown')).rejects.toThrow(NotFoundException);
  });

  it('accept confirms, writes date_confirmed and drops the shared evenings', async () => {
    const { h, plan } = setup();

    const change = await h.service.accept(OTHER, CONV, plan.id as string);

    expect(change.plan.state).toBe('CONFIRMED');
    expect(change.message).toMatchObject({
      senderId: OTHER,
      systemKey: 'date_confirmed',
      systemRef: plan.id,
    });
    expect(h.availability.rows).toHaveLength(0);
  });

  it('decline sets DECLINED with date_declined and keeps the evenings', async () => {
    const { h, plan } = setup();

    const change = await h.service.decline(OTHER, CONV, plan.id as string);

    expect(change.plan.state).toBe('DECLINED');
    expect(change.message.systemKey).toBe('date_declined');
    expect(h.availability.rows).toHaveLength(2);
  });

  it('a proposal that is no longer open answers 409 and writes nothing', async () => {
    const { h, plan } = setup();
    await h.service.accept(OTHER, CONV, plan.id as string);
    const before = h.messages.rows.length;

    expect(await codeOf(h.service.accept(OTHER, CONV, plan.id as string))).toBe(DATE_PLAN_NOT_OPEN);
    expect(await codeOf(h.service.decline(OTHER, CONV, plan.id as string))).toBe(
      DATE_PLAN_NOT_OPEN
    );
    expect(h.messages.rows).toHaveLength(before);
  });
});

describe('cancel', () => {
  it('either person can cancel a PROPOSED plan', async () => {
    for (const userId of [ME, OTHER]) {
      const h = build();
      const plan = h.plans.add(planRow({ proposerId: ME }));
      const change = await h.service.cancel(userId, CONV, plan.id as string);
      expect(change.plan).toMatchObject({ state: 'CANCELLED', cancelledBy: userId });
      expect(change.message).toMatchObject({ systemKey: 'date_cancelled', systemReason: null });
    }
  });

  it('either person can cancel a CONFIRMED plan, with the reason key in the message', async () => {
    for (const userId of [ME, OTHER]) {
      const h = build();
      const plan = h.plans.add(planRow({ proposerId: ME, state: 'CONFIRMED' }));
      h.checkIns.add({ planId: plan.id, userId: ME, at: new Date(), sentAt: null });

      const change = await h.service.cancel(userId, CONV, plan.id as string, 'something_came_up');

      expect(change.plan).toMatchObject({
        state: 'CANCELLED',
        cancelReasonKey: 'something_came_up',
      });
      expect(change.message).toMatchObject({
        systemKey: 'date_cancelled',
        systemReason: 'something_came_up',
        systemRef: plan.id,
      });
      expect(h.checkIns.rows).toHaveLength(0);
    }
  });

  it('a declined, cancelled or foreign plan cannot be cancelled', async () => {
    const h = build();
    const declined = h.plans.add(planRow({ state: 'DECLINED' }));
    const cancelled = h.plans.add(planRow({ state: 'CANCELLED' }));
    expect(await codeOf(h.service.cancel(ME, CONV, declined.id as string))).toBe(
      DATE_PLAN_NOT_OPEN
    );
    expect(await codeOf(h.service.cancel(ME, CONV, cancelled.id as string))).toBe(
      DATE_PLAN_NOT_OPEN
    );
    await expect(h.service.cancel(STRANGER, CONV, declined.id as string)).rejects.toThrow(
      NotFoundException
    );
  });
});

describe('check-in', () => {
  const START = new Date('2026-12-05T18:30:00Z');
  const confirmed = (h: ReturnType<typeof build>) =>
    h.plans.add(planRow({ state: 'CONFIRMED', proposerId: OTHER }));

  it('accepts a time from the start up to 6 hours later, both ends included', async () => {
    const h = build();
    const plan = confirmed(h);
    for (const at of [
      START,
      new Date(START.getTime() + CHECK_IN_WINDOW_MS),
      '2026-12-05T20:00:00Z',
    ]) {
      const iso = typeof at === 'string' ? at : at.toISOString();
      const view = await h.service.setCheckIn(ME, CONV, plan.id as string, iso);
      expect(view.checkIn).toEqual({ at: new Date(iso).toISOString(), sent: false });
    }
    expect(h.checkIns.rows).toHaveLength(1); // one per user and plan
  });

  it('rejects a time before the start, after start + 6 h, or that is not a date', async () => {
    const h = build();
    const plan = confirmed(h);
    for (const at of [
      new Date(START.getTime() - 1000).toISOString(),
      new Date(START.getTime() + CHECK_IN_WINDOW_MS + 1000).toISOString(),
      'not-a-date',
    ]) {
      await expect(h.service.setCheckIn(ME, CONV, plan.id as string, at)).rejects.toThrow(
        BadRequestException
      );
    }
    expect(h.checkIns.rows).toHaveLength(0);
  });

  it('needs a CONFIRMED plan', async () => {
    const h = build();
    const plan = h.plans.add(planRow({ state: 'PROPOSED' }));
    expect(
      await codeOf(h.service.setCheckIn(ME, CONV, plan.id as string, START.toISOString()))
    ).toBe(DATE_PLAN_NOT_CONFIRMED);
  });

  it('changing the time re-arms a check-in that was already sent', async () => {
    const h = build();
    const plan = confirmed(h);
    h.checkIns.add({ planId: plan.id, userId: ME, at: START, sentAt: NOW });

    const view = await h.service.setCheckIn(ME, CONV, plan.id as string, '2026-12-05T21:00:00Z');

    expect(view.checkIn).toEqual({ at: '2026-12-05T21:00:00.000Z', sent: false });
  });

  it('is private: the other participant never sees it, the owner does, DELETE removes it', async () => {
    const h = build();
    const plan = confirmed(h);
    await h.service.setCheckIn(ME, CONV, plan.id as string, START.toISOString());

    const mine = await h.service.getCurrentPlan(ME, CONV, NOW);
    const theirs = await h.service.getCurrentPlan(OTHER, CONV, NOW);

    expect(mine?.checkIn).toEqual({ at: START.toISOString(), sent: false });
    expect(theirs?.checkIn).toBeNull();
    expect(JSON.stringify(theirs)).not.toContain(START.toISOString().slice(11, 16) + ':00.000Z"}');

    const removed = await h.service.removeCheckIn(ME, CONV, plan.id as string);
    expect(removed.checkIn).toBeNull();
    expect(h.checkIns.rows).toHaveLength(0);
  });

  it('a stranger cannot set one', async () => {
    const h = build();
    const plan = confirmed(h);
    await expect(
      h.service.setCheckIn(STRANGER, CONV, plan.id as string, START.toISOString())
    ).rejects.toThrow(NotFoundException);
  });
});

describe('read', () => {
  it('returns null when there is no plan', async () => {
    expect(await build().service.getCurrentPlan(ME, CONV, NOW)).toBeNull();
  });

  it('returns the newest plan of the last 14 days in any state, never an older one', async () => {
    const h = build();
    h.plans.add(planRow({ state: 'DECLINED', createdAt: new Date('2026-11-01T10:00:00Z') }));
    expect(await h.service.getCurrentPlan(ME, CONV, NOW)).toBeNull();

    h.plans.add(planRow({ state: 'CANCELLED', createdAt: new Date('2026-12-01T10:00:00Z') }));
    h.plans.add(planRow({ state: 'DECLINED', createdAt: new Date('2026-12-03T10:00:00Z') }));
    const plan = await h.service.getCurrentPlan(OTHER, CONV, NOW);
    expect(plan?.state).toBe('DECLINED');
  });
});

describe('block', () => {
  it('subscribes to blocks and cancels the open plan silently (no message), check-ins removed', async () => {
    const h = build();
    h.service.onModuleInit();
    const listener = h.safetyEvents.onUserBlocked.mock.calls[0]![0] as (e: unknown) => void;
    const open = h.plans.add(planRow({ state: 'CONFIRMED' }));
    const done = h.plans.add(planRow({ state: 'DECLINED' }));
    h.checkIns.add({ planId: open.id, userId: ME, at: NOW, sentAt: null });
    free(h, ME, '2026-12-06');

    listener({ blockerUserId: OTHER, blockedUserId: ME });
    await new Promise((resolve) => setImmediate(resolve));

    expect(open.state).toBe('CANCELLED');
    expect(done.state).toBe('DECLINED');
    expect(h.checkIns.rows).toHaveLength(0);
    expect(h.availability.rows).toHaveLength(0);
    expect(h.messages.rows).toHaveLength(0);
    expect(h.prisma.conversation.findMany).toHaveBeenCalledWith({
      where: {
        match: {
          OR: [
            { user1Id: OTHER, user2Id: ME },
            { user1Id: ME, user2Id: OTHER },
          ],
        },
      },
      select: { id: true },
    });
  });

  it('never throws out of the event listener', async () => {
    const h = build();
    h.prisma.conversation.findMany.mockRejectedValueOnce(new Error('db down'));
    await expect(h.service.cancelForPair(ME, OTHER)).resolves.toBeUndefined();
  });
});
