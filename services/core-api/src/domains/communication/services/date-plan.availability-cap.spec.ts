/**
 * DatePlanService availability date cap (T-074): at most 10 distinct evenings per user,
 * per conversation, per Amsterdam day. AC1-AC5.
 */

import { SlidingWindowService } from '../../../common/redis/sliding-window.service';
import {
  connectSecondInstance,
  createDisconnectedRedisService,
  createMockRedisService,
} from '../../../common/redis/testing/mock-redis';
import type { RedisService } from '../../../common/redis/redis.service';
import { addDays } from '../date-planner/amsterdam-time';
import { AvailabilityDateCap } from '../date-planner/availability-date-cap.service';
import {
  AVAILABILITY_CHANGE_LIMIT,
  AVAILABILITY_DATE_LIMIT,
  DatePlanService,
} from './date-plan.service';
import { CONV, ME, NOW, OTHER, createPlannerHarness } from './date-plan.test-harness';

const TODAY = '2026-12-05';

/** `count` consecutive days starting `offset` days after `from`. */
const run = (from: string, offset: number, count: number): string[] =>
  Array.from({ length: count }, (_, i) => addDays(from, offset + i));

function build(redis: RedisService = createMockRedisService()) {
  const harness = createPlannerHarness();
  const service = new DatePlanService(
    harness.prisma as never,
    { onUserBlocked: jest.fn() } as never,
    new SlidingWindowService(redis),
    new AvailabilityDateCap(redis)
  );
  return { ...harness, service, redis };
}

type Built = ReturnType<typeof build>;

const stored = (h: Built) =>
  h.availability.rows.map((r) => (r.date as Date).toISOString().slice(0, 10)).sort();

async function errorOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error as { getStatus(): number; getResponse(): { code?: string; message?: string } };
  }
  throw new Error('expected a rejection');
}

/** 7 days, then 2 swapped, then 1 swapped: a union of 10 in the 3 allowed changes. */
const FIRST = run(TODAY, 0, 7); // 12-05 .. 12-11
const SECOND = [...run(TODAY, 0, 5), ...run(TODAY, 7, 2)]; // + 12-12, 12-13 (union 9)
const THIRD = [...run(TODAY, 0, 6), addDays(TODAY, 9)]; // + 12-14 (union 10)
/** Another union of 10 reached in two changes. */
const TEN = [...run(TODAY, 0, 4), ...run(TODAY, 7, 3)];

describe('availability distinct date cap', () => {
  it('AC1: sets whose union is 10 distinct dates in one day are all accepted', async () => {
    const h = build();
    for (const dates of [FIRST, SECOND, THIRD]) {
      await expect(h.service.setAvailability(ME, CONV, dates, NOW)).resolves.toBeDefined();
    }
    expect(new Set([...FIRST, ...SECOND, ...THIRD]).size).toBe(10);
    expect(stored(h)).toEqual([...THIRD].sort());
  });

  it('AC2: an 11th distinct date is 429 AVAILABILITY_DATE_LIMIT, nothing changes, the slot is kept', async () => {
    const h = build();
    await h.service.setAvailability(ME, CONV, FIRST, NOW);
    await h.service.setAvailability(ME, CONV, TEN, NOW); // union now 10
    const before = stored(h);

    const eleventh = [...run(TODAY, 0, 5), addDays(TODAY, 14)];
    const error = await errorOf(h.service.setAvailability(ME, CONV, eleventh, NOW));
    expect(error.getStatus()).toBe(429);
    expect(error.getResponse()).toMatchObject({
      code: AVAILABILITY_DATE_LIMIT,
      message: 'You can pick at most 10 different evenings a day',
    });
    expect(stored(h)).toEqual(before);

    // 2 changes were used, the rejected one did not take the third: a valid one still works...
    await expect(h.service.setAvailability(ME, CONV, FIRST, NOW)).resolves.toBeDefined();
    // ...and now all 3 are gone
    const limited = await errorOf(h.service.setAvailability(ME, CONV, FIRST, NOW));
    expect(limited.getResponse()).toMatchObject({ code: AVAILABILITY_CHANGE_LIMIT });
  });

  it('AC2: invalid input and a failed write do not add dates', async () => {
    const h = build();
    await expect(h.service.setAvailability(ME, CONV, ['2026-02-30'], NOW)).rejects.toThrow();
    h.prisma.$transaction.mockRejectedValueOnce(new Error('db down'));
    await expect(h.service.setAvailability(ME, CONV, run(TODAY, 0, 7), NOW)).rejects.toThrow(
      'db down'
    );
    // 7 rolled back: a full 7 + 3 new still fits in 10
    await h.service.setAvailability(ME, CONV, run(TODAY, 7, 7), NOW);
    await expect(
      h.service.setAvailability(ME, CONV, [...run(TODAY, 7, 5), ...run(TODAY, 0, 2)], NOW)
    ).resolves.toBeDefined();
  });

  describe('a failed write', () => {
    const key = `date-avail-dates:${CONV}:${ME}:${TODAY}`;
    const members = (h: Built) =>
      (h.redis.getClient() as { smembers(k: string): Promise<string[]> }).smembers(key);

    it('releases only added dates that are not in the stored set', async () => {
      const h = build();
      await h.service.setAvailability(ME, CONV, FIRST, NOW); // 7 stored and counted
      h.prisma.$transaction.mockRejectedValueOnce(new Error('db down'));
      // 5 already counted + stored, 2 new; the write fails and the stored set stays FIRST
      const next = [...FIRST.slice(0, 5), addDays(TODAY, 8), addDays(TODAY, 9)];
      await expect(h.service.setAvailability(ME, CONV, next, NOW)).rejects.toThrow('db down');

      // the 2 new ones are gone again; the 7 from the earlier request are still counted
      expect((await members(h)).sort()).toEqual([...FIRST].sort());
    });

    it('keeps an added date that the stored set now holds (a parallel write won)', async () => {
      const h = build();
      const parallel = addDays(TODAY, 8);
      h.prisma.$transaction.mockImplementationOnce(async () => {
        h.availability.add({ conversationId: CONV, userId: ME, date: new Date(parallel) });
        throw new Error('db down');
      });
      await expect(
        h.service.setAvailability(ME, CONV, [...FIRST.slice(0, 2), parallel], NOW)
      ).rejects.toThrow('db down');
      expect(await members(h)).toEqual(expect.arrayContaining([parallel]));
    });

    it('releases nothing when the stored set cannot be read', async () => {
      const h = build();
      h.prisma.$transaction.mockRejectedValueOnce(new Error('db down'));
      h.prisma.dateAvailability.findMany.mockRejectedValueOnce(new Error('read failed'));
      await expect(h.service.setAvailability(ME, CONV, FIRST, NOW)).rejects.toThrow('db down');
      expect((await members(h)).sort()).toEqual([...FIRST].sort());
    });
  });

  it('AC3: re-submitting counted dates costs nothing; the change limit still applies and adds nothing', async () => {
    const h = build();
    for (let i = 0; i < 3; i++) {
      await h.service.setAvailability(ME, CONV, FIRST, NOW);
    }
    const key = `date-avail-dates:${CONV}:${ME}:${TODAY}`;
    const count = () => (h.redis.getClient() as { scard(k: string): Promise<number> }).scard(key);
    expect(await count()).toBe(7);

    const fourth = [...FIRST.slice(0, 4), ...run(TODAY, 8, 3)];
    const error = await errorOf(h.service.setAvailability(ME, CONV, fourth, NOW));
    expect(error.getResponse()).toMatchObject({ code: AVAILABILITY_CHANGE_LIMIT });
    expect(await count()).toBe(7);
  });

  it('AC4: counted per user and resets at Amsterdam midnight (including a DST-change day)', async () => {
    const h = build();
    // 2026-10-25 is the day the clocks go back (25 h long); 00:30 CEST = 22:30Z the day before
    const start = new Date('2026-10-24T22:30:00Z');
    const day = '2026-10-25';
    await h.service.setAvailability(ME, CONV, run(day, 0, 7), start);
    await h.service.setAvailability(ME, CONV, [...run(day, 0, 4), ...run(day, 7, 3)], start);
    const over = [...run(day, 1, 3), ...run(day, 10, 4)]; // 3 counted + 4 new = 11
    const late = new Date('2026-10-25T22:59:00Z'); // 23:59 CET, still the 25th
    const error = await errorOf(h.service.setAvailability(ME, CONV, over, late));
    expect(error.getResponse()).toMatchObject({ code: AVAILABILITY_DATE_LIMIT });

    // the other person has their own count (their own set is never part of the answer)
    await expect(h.service.setAvailability(OTHER, CONV, over, late)).resolves.toBeDefined();

    // 00:00 CET on the 26th is a new day, and the same request now fits
    const next = new Date('2026-10-25T23:00:00Z');
    await expect(h.service.setAvailability(ME, CONV, over, next)).resolves.toBeDefined();
  });

  it('AC4: the count is per conversation', async () => {
    const redis = createMockRedisService();
    const cap = new AvailabilityDateCap(redis);
    const dates = run(TODAY, 0, 7);
    await cap.reserve(`conv-a:${ME}:${TODAY}`, dates);
    await cap.reserve(`conv-a:${ME}:${TODAY}`, run(TODAY, 7, 3));
    expect((await cap.reserve(`conv-a:${ME}:${TODAY}`, run(TODAY, 10, 1))).allowed).toBe(false);
    expect((await cap.reserve(`conv-b:${ME}:${TODAY}`, run(TODAY, 10, 1))).allowed).toBe(true);
  });

  describe('AC5: concurrent requests', () => {
    const left = run(TODAY, 0, 6);
    const right = run(TODAY, 6, 6);

    const race = async (h: Built, other: Built = h) => {
      const results = await Promise.allSettled([
        h.service.setAvailability(ME, CONV, left, NOW),
        other.service.setAvailability(ME, CONV, right, NOW),
      ]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      const rejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
      expect(rejected.reason.getResponse()).toMatchObject({ code: AVAILABILITY_DATE_LIMIT });
    };

    it('on Redis: only one of two requests that together exceed 10 succeeds', async () => {
      await race(build());
    });

    it('across two instances sharing one Redis', async () => {
      const first = build();
      const second = build(connectSecondInstance(first.redis));
      await race(first, second);
    });

    it('without Redis (in-memory fallback)', async () => {
      await race(build(createDisconnectedRedisService()));
    });
  });
});
