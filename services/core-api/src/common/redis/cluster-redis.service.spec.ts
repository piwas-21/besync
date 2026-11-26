/**
 * ClusterRedisService - the shared publish / subscribe connections
 */

import { ClusterRedisService } from './cluster-redis.service';

const created: Array<{ url: string; options: any; quit: jest.Mock; on: jest.Mock }> = [];

jest.mock('ioredis', () => ({
  __esModule: true,
  default: jest.fn((url: string, options: unknown) => {
    const client = {
      url,
      options,
      quit: jest.fn().mockResolvedValue('OK'),
      disconnect: jest.fn(),
      on: jest.fn(),
    };
    created.push(client);
    return client;
  }),
}));

const config = (url?: string) => ({ get: jest.fn(() => url) }) as any;

describe('ClusterRedisService', () => {
  beforeEach(() => {
    created.length = 0;
  });

  it('is off without REDIS_URL: no connections at all', () => {
    const service = new ClusterRedisService(config(undefined));

    expect(service.isEnabled()).toBe(false);
    expect(service.getClients()).toBeNull();
    expect(created).toHaveLength(0);
  });

  it('is off for a blank REDIS_URL', () => {
    expect(new ClusterRedisService(config('   ')).getClients()).toBeNull();
  });

  it('opens one publisher and one subscriber on the configured URL, once', () => {
    const service = new ClusterRedisService(config('redis://redis:6379'));

    const first = service.getClients();
    const second = service.getClients();

    expect(service.isEnabled()).toBe(true);
    expect(first).toBe(second);
    expect(created.map((c) => c.url)).toEqual(['redis://redis:6379', 'redis://redis:6379']);
    expect(first?.pub).not.toBe(first?.sub);
  });

  it('queues commands across a reconnect instead of rejecting them (the adapter does not handle rejections)', () => {
    new ClusterRedisService(config('redis://redis:6379')).getClients();

    expect(created.every((c) => c.options.maxRetriesPerRequest === null)).toBe(true);
  });

  it('keeps reconnecting in production (capped backoff), gives up in development', () => {
    const original = process.env.NODE_ENV;
    try {
      new ClusterRedisService(config('redis://redis:6379')).getClients();
      const retry = created[0]!.options.retryStrategy as (times: number) => number | null;

      process.env.NODE_ENV = 'production';
      expect(retry(1000)).toBe(3000);
      process.env.NODE_ENV = 'development';
      expect(retry(4)).toBeNull();
    } finally {
      process.env.NODE_ENV = original;
    }
  });

  it('logs connection errors instead of crashing on an unhandled error event', () => {
    new ClusterRedisService(config('redis://redis:6379')).getClients();

    for (const client of created) {
      expect(client.on).toHaveBeenCalledWith('error', expect.any(Function));
    }
  });

  it('quits both connections on shutdown, and is a no-op if never used', async () => {
    const unused = new ClusterRedisService(config('redis://redis:6379'));
    await expect(unused.onModuleDestroy()).resolves.toBeUndefined();

    unused.getClients();
    await unused.onModuleDestroy();

    expect(created.every((c) => c.quit.mock.calls.length === 1)).toBe(true);
  });
});
