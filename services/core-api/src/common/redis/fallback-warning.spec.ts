/**
 * Fallback warning: loud (but rate-limited) in production-like mode, silent in development / test,
 * and wired into every Redis-backed store.
 */

import { Logger } from '@nestjs/common';
import { createFallbackWarner } from './fallback-warning';
import { DelayedQueueService } from './delayed-queue.service';
import { RecordStoreService } from './record-store.service';
import { RedisThrottlerStorage } from './redis-throttler.storage';
import { SlidingWindowService } from './sliding-window.service';
import { createDisconnectedRedisService } from './testing/mock-redis';

describe('createFallbackWarner', () => {
  const originalEnv = process.env.NODE_ENV;
  const logger = { warn: jest.fn() } as unknown as Logger;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    (logger.warn as jest.Mock).mockClear();
  });
  afterEach(() => {
    jest.useRealTimers();
    process.env.NODE_ENV = originalEnv;
  });

  it('warns in production-like mode, at most once per interval', () => {
    process.env.NODE_ENV = 'production';
    const warn = createFallbackWarner(logger, 'rate limiting', 60_000);

    warn();
    warn();
    warn();
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('rate limiting'));
    expect(logger.warn).toHaveBeenCalledWith(
      expect.stringContaining('NOT shared between instances')
    );

    jest.advanceTimersByTime(59_999);
    warn();
    expect(logger.warn).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(1);
    warn();
    expect(logger.warn).toHaveBeenCalledTimes(2);
  });

  it('treats an unset NODE_ENV as production', () => {
    delete process.env.NODE_ENV;

    createFallbackWarner(logger, 'x')();

    expect(logger.warn).toHaveBeenCalledTimes(1);
  });

  it.each(['development', 'test'])(
    'stays silent in %s (single instance is the normal mode there)',
    (env) => {
      process.env.NODE_ENV = env;

      createFallbackWarner(logger, 'x')();

      expect(logger.warn).not.toHaveBeenCalled();
    }
  );

  describe('wired into every store (production-like, Redis down)', () => {
    beforeEach(() => {
      process.env.NODE_ENV = 'production';
    });
    const down = () => createDisconnectedRedisService();
    const spyWarn = (service: object) =>
      jest
        .spyOn((service as { logger: Logger }).logger, 'warn')
        .mockImplementation(() => undefined);

    it('sliding window', async () => {
      const service = new SlidingWindowService(down());
      const warn = spyWarn(service);

      await service.tryConsume('k', 1, 1000);
      await service.tryConsume('k', 1, 1000);

      expect(warn).toHaveBeenCalledTimes(1); // rate-limited
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('rate limiting'));
    });

    it('record store', async () => {
      const service = new RecordStoreService(down());
      const warn = spyWarn(service);

      await service.create('k', { a: '1' }, 1000);
      await service.get('k');

      expect(warn).toHaveBeenCalledTimes(1);
    });

    it('delayed queue (schedule and the poller claim)', async () => {
      const service = new DelayedQueueService(down());
      const warn = spyWarn(service);

      await service.claimDue('q', 10, 1000);

      expect(warn).toHaveBeenCalledTimes(1);
    });

    it('per-IP throttler storage', async () => {
      const service = new RedisThrottlerStorage(down());
      const warn = spyWarn(service);

      await service.increment('ip', 1000, 5, 1000, 'short');

      expect(warn).toHaveBeenCalledTimes(1);
      service.onApplicationShutdown();
    });
  });
});
