import { HttpException } from '@nestjs/common';
import {
  DAILY_LIKES_REACHED,
  DEFAULT_DAILY_PICKS,
  PREMIUM_DAILY_PICKS,
  assertWithinDailyLikes,
  dailyLikeLimit,
  loadUserDayStart,
  lockUserLikes,
  remainingPicks,
  todaysLikedUserIds,
  todaysPickedUserIds,
} from './daily-likes';

describe('daily-likes', () => {
  it('limits are free 10 and Premium 25', () => {
    expect(DEFAULT_DAILY_PICKS).toBe(10);
    expect(PREMIUM_DAILY_PICKS).toBe(25);
    expect(dailyLikeLimit(false)).toBe(10);
    expect(dailyLikeLimit(true)).toBe(25);
  });

  it('remainingPicks never goes below zero', () => {
    expect(remainingPicks(10, 3)).toBe(7);
    expect(remainingPicks(10, 10)).toBe(0);
    expect(remainingPicks(10, 14)).toBe(0);
  });

  describe('assertWithinDailyLikes', () => {
    const ids = (n: number) => Array.from({ length: n }, (_v, i) => `u${i}`);

    it('passes below the limit', () => {
      expect(() => assertWithinDailyLikes(ids(9), 'new', 10)).not.toThrow();
    });

    it('throws 429 DAILY_LIKES_REACHED at the limit, with the limit in the body', () => {
      try {
        assertWithinDailyLikes(ids(10), 'new', 10);
        throw new Error('should have thrown');
      } catch (e) {
        expect(e).toBeInstanceOf(HttpException);
        expect((e as HttpException).getStatus()).toBe(429);
        expect((e as HttpException).getResponse()).toEqual({
          statusCode: 429,
          error: 'Too Many Requests',
          message: expect.any(String),
          code: DAILY_LIKES_REACHED,
          dailyLimit: 10,
        });
      }
    });

    it('lets a repeat like of someone already liked today through at the limit', () => {
      expect(() => assertWithinDailyLikes(ids(10), 'u4', 10)).not.toThrow();
    });
  });

  it('todaysPickedUserIds leaves replies out; todaysLikedUserIds keeps them (T-221)', async () => {
    const findMany = jest.fn().mockResolvedValue([{ toUserId: 'a' }]);
    const start = new Date('2026-11-30T00:00:00Z');

    await todaysPickedUserIds({ like: { findMany } } as never, 'me', start);

    expect(findMany).toHaveBeenCalledWith({
      where: { fromUserId: 'me', createdAt: { gte: start }, isResponse: false },
      select: { toUserId: true },
    });
  });

  it('todaysLikedUserIds selects the target and the day start only', async () => {
    const findMany = jest.fn().mockResolvedValue([{ toUserId: 'a' }, { toUserId: 'b' }]);
    const start = new Date('2026-11-30T00:00:00Z');

    const result = await todaysLikedUserIds({ like: { findMany } } as never, 'me', start);

    expect(result).toEqual(['a', 'b']);
    expect(findMany).toHaveBeenCalledWith({
      where: { fromUserId: 'me', createdAt: { gte: start } },
      select: { toUserId: true },
    });
  });

  describe('loadUserDayStart', () => {
    const now = new Date('2026-06-10T22:30:00Z');
    const dbWith = (timezone: string | null | undefined) =>
      ({
        user: {
          findUnique: jest.fn().mockResolvedValue(timezone === undefined ? null : { timezone }),
        },
      }) as never;

    it("uses the user's stored timezone", async () => {
      expect(await loadUserDayStart(dbWith('Europe/Amsterdam'), 'me', now)).toEqual(
        new Date('2026-06-10T22:00:00Z')
      );
    });

    it('is UTC when none is stored or the user is unknown', async () => {
      const utc = new Date('2026-06-10T00:00:00Z');
      expect(await loadUserDayStart(dbWith(null), 'me', now)).toEqual(utc);
      expect(await loadUserDayStart(dbWith(undefined), 'me', now)).toEqual(utc);
    });
  });

  it('lockUserLikes takes a transaction-scoped advisory lock keyed on the user', async () => {
    const queryRaw = jest.fn().mockResolvedValue([{ locked: 1 }]);

    await lockUserLikes({ $queryRaw: queryRaw } as never, 'user-1');

    const [strings, key] = queryRaw.mock.calls[0];
    expect((strings as string[]).join('?')).toContain('pg_advisory_xact_lock(hashtext(?))');
    expect(key).toBe('likes:user-1');
  });
});
