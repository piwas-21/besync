/**
 * CronLockService: acquire / contend / release / expiry, on real SET NX + Lua (ioredis-mock) and on
 * the in-process fallback (Redis down).
 */

import { Logger } from '@nestjs/common';
import {
  CRON_LOCK_HOLD_AFTER_RUN_MS,
  CRON_LOCK_TTL_MS,
  CronLockService,
} from './cron-lock.service';
import {
  connectSecondInstance,
  createDisconnectedRedisService,
  createMockRedisService,
} from './testing/mock-redis';

const NAME = 'account-purge';
const TTL = 60_000;
const HOLD = 5_000;

describe('CronLockService', () => {
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] });
    jest.setSystemTime(new Date('2026-01-01T03:00:00Z'));
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('keeps the lease longer than any realistic run', () => {
    expect(CRON_LOCK_TTL_MS).toBeGreaterThanOrEqual(30 * 60 * 1000);
  });

  it('holds the lease after a run for minutes, far less than a day', () => {
    expect(CRON_LOCK_HOLD_AFTER_RUN_MS).toBeGreaterThanOrEqual(60 * 1000);
    expect(CRON_LOCK_HOLD_AFTER_RUN_MS).toBeLessThan(CRON_LOCK_TTL_MS);
  });

  describe.each([
    ['Redis', () => createMockRedisService()],
    ['in-process fallback (Redis down)', () => createDisconnectedRedisService()],
  ])('backed by %s', (_label, makeRedis) => {
    let lock: CronLockService;

    beforeEach(() => {
      lock = new CronLockService(makeRedis());
    });

    it('grants the lock once and refuses a second taker', async () => {
      const first = await lock.acquire(NAME, TTL);
      const second = await lock.acquire(NAME, TTL);

      expect(first).not.toBeNull();
      expect(second).toBeNull();
    });

    it('locks are per name', async () => {
      await lock.acquire(NAME, TTL);

      await expect(lock.acquire('device-token-cleanup', TTL)).resolves.not.toBeNull();
    });

    it('can be taken again after release', async () => {
      const first = await lock.acquire(NAME, TTL);
      await lock.release(first!);

      await expect(lock.acquire(NAME, TTL)).resolves.not.toBeNull();
    });

    it('expires after its TTL when the holder never releases (crash)', async () => {
      await lock.acquire(NAME, TTL);
      jest.advanceTimersByTime(TTL + 1);

      await expect(lock.acquire(NAME, TTL)).resolves.not.toBeNull();
    });

    it('a stale holder cannot release the new owner’s lock', async () => {
      const stale = await lock.acquire(NAME, TTL);
      jest.advanceTimersByTime(TTL + 1);
      const owner = await lock.acquire(NAME, TTL);

      await lock.release(stale!);

      expect(owner).not.toBeNull();
      await expect(lock.acquire(NAME, TTL)).resolves.toBeNull();
    });

    it('uses a different random token per acquisition', async () => {
      const a = await lock.acquire('a', TTL);
      const b = await lock.acquire('b', TTL);

      expect(a!.token).not.toBe(b!.token);
      expect(a!.token).toMatch(/^[0-9a-f]{32}$/);
    });

    it('runExclusive runs the task, returns its value and holds the lease for the hold window', async () => {
      const result = await lock.runExclusive(NAME, async () => 42, TTL, HOLD);

      expect(result).toEqual({ acquired: true, value: 42 });
      // A replica whose trigger fires slightly later still finds the lock held.
      await expect(lock.acquire(NAME, TTL)).resolves.toBeNull();
      jest.advanceTimersByTime(HOLD + 1);
      await expect(lock.acquire(NAME, TTL)).resolves.not.toBeNull();
    });

    it('a late replica skips the task during the hold window', async () => {
      await lock.runExclusive(NAME, async () => 1, TTL, HOLD);
      const late = jest.fn(async () => 2);

      await expect(lock.runExclusive(NAME, late, TTL, HOLD)).resolves.toEqual({ acquired: false });
      expect(late).not.toHaveBeenCalled();
    });

    it('release with a hold window shortens the lease instead of deleting it', async () => {
      const handle = await lock.acquire(NAME, TTL);
      await lock.release(handle!, HOLD);

      await expect(lock.acquire(NAME, TTL)).resolves.toBeNull();
      jest.advanceTimersByTime(HOLD + 1);
      await expect(lock.acquire(NAME, TTL)).resolves.not.toBeNull();
    });

    it('a stale holder cannot shorten the new owner’s lease', async () => {
      const stale = await lock.acquire(NAME, TTL);
      jest.advanceTimersByTime(TTL + 1);
      await lock.acquire(NAME, TTL);

      await lock.release(stale!, HOLD);
      jest.advanceTimersByTime(HOLD + 1);

      await expect(lock.acquire(NAME, TTL)).resolves.toBeNull();
    });

    it('runExclusive skips the task while the lock is held', async () => {
      await lock.acquire(NAME, TTL);
      const task = jest.fn(async () => 1);

      await expect(lock.runExclusive(NAME, task, TTL)).resolves.toEqual({ acquired: false });
      expect(task).not.toHaveBeenCalled();
    });

    it('runExclusive releases at once when the task throws (a late replica may retry)', async () => {
      await expect(
        lock.runExclusive(NAME, async () => Promise.reject(new Error('boom')), TTL, HOLD)
      ).rejects.toThrow('boom');

      await expect(lock.acquire(NAME, TTL)).resolves.not.toBeNull();
    });
  });

  it('release never throws when Redis fails, on both the hold and the delete path', async () => {
    const redis = createMockRedisService();
    const lock = new CronLockService(redis);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const handle = await lock.acquire(NAME, TTL);
    jest.spyOn(redis, 'runScript').mockRejectedValue(new Error('redis down'));

    await expect(lock.release(handle!, HOLD)).resolves.toBeUndefined();
    await expect(lock.release(handle!)).resolves.toBeUndefined();
  });

  it('the in-memory fallback does not revive a lease that already expired', async () => {
    const lock = new CronLockService(createDisconnectedRedisService());
    const handle = await lock.acquire(NAME, TTL);
    jest.advanceTimersByTime(TTL + 1);

    await lock.release(handle!, HOLD);

    await expect(lock.acquire(NAME, TTL)).resolves.not.toBeNull();
  });

  it('two instances on one Redis contend for the same lock', async () => {
    const redisA = createMockRedisService();
    const lockA = new CronLockService(redisA);
    const lockB = new CronLockService(connectSecondInstance(redisA));

    const a = await lockA.acquire(NAME, TTL);
    const b = await lockB.acquire(NAME, TTL);

    expect(a).not.toBeNull();
    expect(b).toBeNull();
    await lockA.release(a!);
    await expect(lockB.acquire(NAME, TTL)).resolves.not.toBeNull();
  });

  it('falls back to memory when the Redis call fails', async () => {
    const redis = createMockRedisService();
    jest.spyOn(redis.getClient(), 'set').mockRejectedValue(new Error('down'));
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const lock = new CronLockService(redis);

    await expect(lock.acquire(NAME, TTL)).resolves.not.toBeNull();
    await expect(lock.acquire(NAME, TTL)).resolves.toBeNull();
    expect(error).not.toHaveBeenCalled();
  });
});
