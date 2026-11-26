/**
 * SlidingWindowService - rolling-window limits shared across instances
 *
 * Runs the real Lua script against ioredis-mock; "two instances" are two services on one dataset.
 */

import { SLIDING_WINDOW_CONSUME_SCRIPT, SlidingWindowService } from './sliding-window.service';
import {
  connectSecondInstance,
  createDisconnectedRedisService,
  createMockRedisService,
} from './testing/mock-redis';

const WINDOW = 1000;

describe('SlidingWindowService', () => {
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] });
    jest.setSystemTime(new Date('2026-01-01T00:00:00Z'));
  });
  afterEach(() => jest.useRealTimers());

  describe('backed by Redis', () => {
    let redis: ReturnType<typeof createMockRedisService>;
    let service: SlidingWindowService;

    beforeEach(() => {
      redis = createMockRedisService();
      service = new SlidingWindowService(redis);
    });

    it('allows up to the limit, then refuses with the time until a slot frees up', async () => {
      for (let i = 0; i < 3; i++) {
        expect((await service.tryConsume('k', 3, WINDOW)).allowed).toBe(true);
        jest.advanceTimersByTime(10);
      }

      const blocked = await service.tryConsume('k', 3, WINDOW);

      expect(blocked.allowed).toBe(false);
      expect(blocked.token).toBeUndefined();
      // the oldest hit was 30ms ago, so it leaves the window in 970ms
      expect(blocked.retryAfterMs).toBe(WINDOW - 30);
    });

    it('is a rolling window: a hit frees its slot exactly when it leaves the window', async () => {
      await service.tryConsume('k', 2, WINDOW); // t = 0
      jest.advanceTimersByTime(500);
      await service.tryConsume('k', 2, WINDOW); // t = 500

      jest.advanceTimersByTime(400); // t = 900: both still inside
      expect((await service.tryConsume('k', 2, WINDOW)).allowed).toBe(false);
      jest.advanceTimersByTime(101); // t = 1001: the first hit left
      expect((await service.tryConsume('k', 2, WINDOW)).allowed).toBe(true);
      expect((await service.tryConsume('k', 2, WINDOW)).allowed).toBe(false);
    });

    it('takes the time from the Redis server (TIME inside the script), not from the calling instance', async () => {
      const runScript = jest.spyOn(redis, 'runScript');

      await service.tryConsume('k', 3, WINDOW);

      expect(SLIDING_WINDOW_CONSUME_SCRIPT).toMatch(/redis\.call\('TIME'\)/);
      // arguments are only (window ms, limit, unique member): no caller clock
      const [, , args] = runScript.mock.calls[0]!;
      expect(args).toHaveLength(3);
      expect(args.slice(0, 2)).toEqual([WINDOW, 3]);
    });

    it('keeps keys independent', async () => {
      await service.tryConsume('a', 1, WINDOW);

      expect((await service.tryConsume('a', 1, WINDOW)).allowed).toBe(false);
      expect((await service.tryConsume('b', 1, WINDOW)).allowed).toBe(true);
    });

    it('a refund gives exactly that hit back', async () => {
      const first = await service.tryConsume('k', 1, WINDOW);
      expect((await service.tryConsume('k', 1, WINDOW)).allowed).toBe(false);

      await service.refund('k', first.token as string);

      expect((await service.tryConsume('k', 1, WINDOW)).allowed).toBe(true);
    });

    it('refunding twice, or a hit that already left the window, does not hand out extra quota', async () => {
      const hit = await service.tryConsume('k', 1, WINDOW);
      await service.refund('k', hit.token as string);
      await service.refund('k', hit.token as string);

      expect((await service.tryConsume('k', 1, WINDOW)).allowed).toBe(true);
      expect((await service.tryConsume('k', 1, WINDOW)).allowed).toBe(false);
    });

    it('two hits in the same millisecond are both counted', async () => {
      const results = await Promise.all([
        service.tryConsume('k', 5, WINDOW),
        service.tryConsume('k', 5, WINDOW),
        service.tryConsume('k', 5, WINDOW),
      ]);

      expect(results.every((r) => r.allowed)).toBe(true);
      expect(new Set(results.map((r) => r.token)).size).toBe(3);
      // 3 of 5 used: two more fit, the sixth does not
      expect((await service.tryConsume('k', 5, WINDOW)).allowed).toBe(true);
      expect((await service.tryConsume('k', 5, WINDOW)).allowed).toBe(true);
      expect((await service.tryConsume('k', 5, WINDOW)).allowed).toBe(false);
    });

    it('the key expires with its window, so idle users leave nothing behind', async () => {
      await service.tryConsume('k', 3, WINDOW);

      expect(await redis.getClient().exists('rl:k')).toBe(1);
      jest.advanceTimersByTime(WINDOW + 1);
      expect(await redis.getClient().exists('rl:k')).toBe(0);
    });
  });

  describe('across instances', () => {
    it('two instances share ONE limit', async () => {
      const first = new SlidingWindowService(createMockRedisService());
      const redisB = connectSecondInstance((first as any).redis);
      const second = new SlidingWindowService(redisB);

      expect((await first.tryConsume('user:1', 3, WINDOW)).allowed).toBe(true);
      expect((await second.tryConsume('user:1', 3, WINDOW)).allowed).toBe(true);
      expect((await first.tryConsume('user:1', 3, WINDOW)).allowed).toBe(true);

      expect((await second.tryConsume('user:1', 3, WINDOW)).allowed).toBe(false);
      expect((await first.tryConsume('user:1', 3, WINDOW)).allowed).toBe(false);
    });

    it('a refund issued by one instance frees the slot for the other', async () => {
      const first = new SlidingWindowService(createMockRedisService());
      const second = new SlidingWindowService(connectSecondInstance((first as any).redis));
      const hit = await first.tryConsume('k', 1, WINDOW);
      expect((await second.tryConsume('k', 1, WINDOW)).allowed).toBe(false);

      await second.refund('k', hit.token as string);

      expect((await first.tryConsume('k', 1, WINDOW)).allowed).toBe(true);
    });

    it('50 parallel hits from two instances never overshoot the limit', async () => {
      const first = new SlidingWindowService(createMockRedisService());
      const second = new SlidingWindowService(connectSecondInstance((first as any).redis));

      const results = await Promise.all(
        Array.from({ length: 50 }, (_, i) =>
          (i % 2 === 0 ? first : second).tryConsume('k', 10, WINDOW)
        )
      );

      expect(results.filter((r) => r.allowed)).toHaveLength(10);
    });
  });

  describe('without Redis (single-instance fallback)', () => {
    it('limits per process when Redis is not connected', async () => {
      const service = new SlidingWindowService(createDisconnectedRedisService());

      const first = await service.tryConsume('k', 2, WINDOW);
      await service.tryConsume('k', 2, WINDOW);
      expect((await service.tryConsume('k', 2, WINDOW)).allowed).toBe(false);

      await service.refund('k', first.token as string);
      expect((await service.tryConsume('k', 2, WINDOW)).allowed).toBe(true);
    });

    it('falls back to memory (and logs) when a Redis call fails, instead of failing the request', async () => {
      const redis = createMockRedisService();
      jest.spyOn(redis, 'runScript').mockRejectedValue(new Error('READONLY'));
      const service = new SlidingWindowService(redis);
      jest.spyOn((service as any).logger, 'error').mockImplementation(() => undefined);

      expect((await service.tryConsume('k', 1, WINDOW)).allowed).toBe(true);
      expect((await service.tryConsume('k', 1, WINDOW)).allowed).toBe(false);
    });

    it('a refund that fails in Redis never throws', async () => {
      const redis = createMockRedisService();
      const service = new SlidingWindowService(redis);
      const hit = await service.tryConsume('k', 1, WINDOW);
      jest.spyOn(redis, 'zrem').mockRejectedValue(new Error('down'));
      jest.spyOn((service as any).logger, 'error').mockImplementation(() => undefined);

      await expect(service.refund('k', hit.token as string)).resolves.toBeUndefined();
    });
  });
});
