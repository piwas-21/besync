/**
 * RedisThrottlerStorage - the global per-IP throttler counted across instances
 */

import { RedisThrottlerStorage } from './redis-throttler.storage';
import {
  connectSecondInstance,
  createDisconnectedRedisService,
  createMockRedisService,
} from './testing/mock-redis';

const TTL = 10_000; // ms, as configured in AppModule
const LIMIT = 3;
const BLOCK = 10_000;

describe('RedisThrottlerStorage', () => {
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] });
    jest.setSystemTime(new Date('2026-01-01T00:00:00Z'));
  });
  afterEach(() => jest.useRealTimers());

  const hit = (storage: RedisThrottlerStorage, key = 'ip-1', name = 'medium') =>
    storage.increment(key, TTL, LIMIT, BLOCK, name);

  it('counts hits and reports the seconds until the window ends', async () => {
    const storage = new RedisThrottlerStorage(createMockRedisService());

    const first = await hit(storage);
    jest.advanceTimersByTime(2500);
    const second = await hit(storage);

    expect(first).toEqual({
      totalHits: 1,
      timeToExpire: 10,
      isBlocked: false,
      timeToBlockExpire: 0,
    });
    expect(second).toEqual({
      totalHits: 2,
      timeToExpire: 8,
      isBlocked: false,
      timeToBlockExpire: 0,
    });
    storage.onApplicationShutdown();
  });

  it('blocks once the limit is exceeded, for the block duration, without counting while blocked', async () => {
    const storage = new RedisThrottlerStorage(createMockRedisService());
    for (let i = 0; i < LIMIT; i++) await hit(storage);

    const over = await hit(storage);
    const stillBlocked = await hit(storage);

    expect(over).toMatchObject({ totalHits: LIMIT + 1, isBlocked: true, timeToBlockExpire: 10 });
    expect(stillBlocked).toMatchObject({ totalHits: LIMIT + 1, isBlocked: true });
    storage.onApplicationShutdown();
  });

  it('lets the client back in when the block and window have passed', async () => {
    const storage = new RedisThrottlerStorage(createMockRedisService());
    for (let i = 0; i < LIMIT + 1; i++) await hit(storage);

    jest.advanceTimersByTime(BLOCK + 1);
    const after = await hit(storage);

    expect(after).toMatchObject({ totalHits: 1, isBlocked: false });
    storage.onApplicationShutdown();
  });

  it('keeps keys and throttler names apart', async () => {
    const storage = new RedisThrottlerStorage(createMockRedisService());
    for (let i = 0; i < LIMIT + 1; i++) await hit(storage, 'ip-1', 'short');

    await expect(hit(storage, 'ip-2', 'short')).resolves.toMatchObject({
      isBlocked: false,
      totalHits: 1,
    });
    await expect(hit(storage, 'ip-1', 'long')).resolves.toMatchObject({
      isBlocked: false,
      totalHits: 1,
    });
    storage.onApplicationShutdown();
  });

  it('two instances share ONE counter per IP (the point of moving it to Redis)', async () => {
    const redisA = createMockRedisService();
    const a = new RedisThrottlerStorage(redisA);
    const b = new RedisThrottlerStorage(connectSecondInstance(redisA));

    await hit(a);
    await hit(b);
    await hit(a);
    const fourth = await hit(b);

    expect(fourth).toMatchObject({ totalHits: 4, isBlocked: true });
    a.onApplicationShutdown();
    b.onApplicationShutdown();
  });

  it('30 parallel hits over two instances are all counted (no lost updates)', async () => {
    const redisA = createMockRedisService();
    const a = new RedisThrottlerStorage(redisA);
    const b = new RedisThrottlerStorage(connectSecondInstance(redisA));

    const results = await Promise.all(
      Array.from({ length: 30 }, (_, i) => hit(i % 2 === 0 ? a : b))
    );

    expect(results.filter((r) => !r.isBlocked)).toHaveLength(LIMIT);
    a.onApplicationShutdown();
    b.onApplicationShutdown();
  });

  it('falls back to in-memory counting when Redis is down, never refusing because of it', async () => {
    const storage = new RedisThrottlerStorage(createDisconnectedRedisService());

    const results = [];
    for (let i = 0; i < LIMIT + 1; i++) results.push(await hit(storage));

    expect(results.slice(0, LIMIT).every((r) => !r.isBlocked)).toBe(true);
    expect(results[LIMIT]?.isBlocked).toBe(true);
    storage.onApplicationShutdown();
  });

  it('falls back to memory (and logs) when a Redis call fails', async () => {
    const redis = createMockRedisService();
    jest.spyOn(redis, 'runScript').mockRejectedValue(new Error('READONLY'));
    const storage = new RedisThrottlerStorage(redis);
    jest.spyOn((storage as any).logger, 'error').mockImplementation(() => undefined);

    await expect(hit(storage)).resolves.toMatchObject({ totalHits: 1, isBlocked: false });
    storage.onApplicationShutdown();
  });
});
