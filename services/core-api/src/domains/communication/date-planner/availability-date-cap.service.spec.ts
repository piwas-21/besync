/**
 * AvailabilityDateCap (T-074): atomic distinct-date counting on Redis and in memory.
 */

import {
  createDisconnectedRedisService,
  createMockRedisService,
} from '../../../common/redis/testing/mock-redis';
import { AvailabilityDateCap } from './availability-date-cap.service';

const KEY = 'conv:user:2026-12-05';
const days = (from: number, count: number) =>
  Array.from({ length: count }, (_, i) => `2026-12-${String(from + i).padStart(2, '0')}`);

describe.each([
  ['Redis', () => createMockRedisService()],
  ['in-memory fallback', () => createDisconnectedRedisService()],
])('AvailabilityDateCap on %s', (_name, makeRedis) => {
  it('counts the union, treats re-submitted dates as free and refuses the 11th', async () => {
    const cap = new AvailabilityDateCap(makeRedis());
    expect((await cap.reserve(KEY, days(5, 7))).added).toEqual(days(5, 7));
    const second = await cap.reserve(KEY, [...days(5, 4), ...days(12, 3)]);
    expect(second).toMatchObject({ allowed: true, added: days(12, 3) });
    expect((await cap.reserve(KEY, days(5, 7))).allowed).toBe(true);
    expect(await cap.reserve(KEY, ['2026-12-05', '2026-12-15'])).toMatchObject({
      allowed: false,
      added: [],
    });
  });

  it('a refused request adds nothing', async () => {
    const cap = new AvailabilityDateCap(makeRedis());
    await cap.reserve(KEY, days(5, 7));
    expect((await cap.reserve(KEY, days(20, 4))).allowed).toBe(false);
    expect((await cap.reserve(KEY, days(20, 3))).allowed).toBe(true);
  });

  it('release gives back only what the request added', async () => {
    const cap = new AvailabilityDateCap(makeRedis());
    await cap.reserve(KEY, days(5, 7));
    const second = await cap.reserve(KEY, days(10, 5)); // 10..14: adds 12,13,14 (union 10)
    await cap.release(KEY, second);
    // the 3 released slots are free again for other dates
    expect((await cap.reserve(KEY, days(20, 3))).allowed).toBe(true);
  });
});

describe('AvailabilityDateCap failures', () => {
  it('falls back to memory when the Redis script throws', async () => {
    const redis = createMockRedisService();
    jest.spyOn(redis, 'runScript').mockRejectedValue(new Error('redis down'));
    const cap = new AvailabilityDateCap(redis);
    expect((await cap.reserve(KEY, days(5, 7))).allowed).toBe(true);
    expect((await cap.reserve(KEY, days(12, 4))).allowed).toBe(false);
  });

  it('release never throws when Redis fails', async () => {
    const redis = createMockRedisService();
    const cap = new AvailabilityDateCap(redis);
    await cap.reserve(KEY, days(5, 2));
    jest.spyOn(redis, 'getClient').mockImplementation(() => {
      throw new Error('redis down');
    });
    await expect(cap.release(KEY, { added: days(5, 2), store: 'redis' })).resolves.toBeUndefined();
  });

  it('a release goes back only to the store that counted the dates', async () => {
    const redis = createMockRedisService();
    const cap = new AvailabilityDateCap(redis);
    const counted = await cap.reserve(KEY, days(5, 7)); // Redis
    expect(counted.store).toBe('redis');
    // Redis flaps: the next request is counted in memory
    const spy = jest.spyOn(redis, 'runScript').mockRejectedValueOnce(new Error('flap'));
    const inMemory = await cap.reserve(KEY, days(5, 3));
    spy.mockRestore();
    expect(inMemory.store).toBe('memory');

    // Releasing the memory reservation must not SREM what Redis counted for earlier requests
    await cap.release(KEY, inMemory);
    const members = await redis.getClient().smembers('date-avail-dates:' + KEY);
    expect(members.sort()).toEqual(days(5, 7));

    // while a Redis release does remove from Redis
    await cap.release(KEY, { added: days(5, 3), store: 'redis' });
    const left = await redis.getClient().smembers('date-avail-dates:' + KEY);
    expect(left.sort()).toEqual(days(8, 4));
  });
});
