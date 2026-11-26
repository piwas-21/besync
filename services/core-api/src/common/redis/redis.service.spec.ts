/**
 * RedisService - atomic counter with expiry
 */

import { INCR_WITH_TTL_SCRIPT, RedisService } from './redis.service';
import { createDisconnectedRedisService, createMockRedisService } from './testing/mock-redis';

describe('RedisService.incrWithTtl', () => {
  const build = (status: string) => {
    const client = {
      status,
      eval: jest.fn().mockResolvedValue(1),
      incr: jest.fn(),
      expire: jest.fn(),
    };
    const service = new RedisService({ get: jest.fn() } as any);
    (service as any).client = client;
    return { service, client };
  };

  it('increments and sets the expiry in ONE atomic script, never as two separate commands', async () => {
    const { service, client } = build('ready');

    await expect(service.incrWithTtl('k', 900)).resolves.toBe(1);

    expect(client.eval).toHaveBeenCalledWith(INCR_WITH_TTL_SCRIPT, 1, 'k', '900');
    expect(client.incr).not.toHaveBeenCalled();
    expect(client.expire).not.toHaveBeenCalled();
  });

  it('the script sets the TTL when the key is new, and repairs a counter that lost its TTL', () => {
    expect(INCR_WITH_TTL_SCRIPT).toMatch(/INCR/);
    expect(INCR_WITH_TTL_SCRIPT).toMatch(/value == 1 or redis\.call\('TTL', KEYS\[1\]\) == -1/);
    expect(INCR_WITH_TTL_SCRIPT).toMatch(/EXPIRE/);
  });

  it('returns the counter as a number', async () => {
    const { service, client } = build('ready');
    client.eval.mockResolvedValue('7');

    await expect(service.incrWithTtl('k', 60)).resolves.toBe(7);
  });

  it('returns null without touching Redis when not connected', async () => {
    const { service, client } = build('end');

    await expect(service.incrWithTtl('k', 60)).resolves.toBeNull();
    expect(client.eval).not.toHaveBeenCalled();
  });
});

describe('RedisService script and collection helpers', () => {
  const connected = () => createMockRedisService();
  const down = () => createDisconnectedRedisService();

  it('runScript runs a Lua script with keys and args, and returns null when not connected', async () => {
    const script = 'return {KEYS[1], ARGV[1], ARGV[2]}';

    await expect(connected().runScript(script, ['k'], ['a', 2])).resolves.toEqual(['k', 'a', '2']);
    await expect(down().runScript(script, ['k'], ['a'])).resolves.toBeNull();
  });

  it('zadd / zrem add, re-score and remove sorted-set members; both report "not connected"', async () => {
    const redis = connected();

    await expect(redis.zadd('z', 5, 'a')).resolves.toBe(true);
    await redis.zadd('z', 7, 'b');
    await expect(redis.zrem('z', 'a', 'missing')).resolves.toBe(true);
    await expect(redis.zrem('z')).resolves.toBe(true);

    expect(await redis.getClient().zrange('z', 0, -1)).toEqual(['b']);
    await expect(down().zadd('z', 1, 'a')).resolves.toBe(false);
    await expect(down().zrem('z', 'a')).resolves.toBe(false);
  });

  it('hsetWithTtl overwrites a hash with an expiry; hgetall reads it and returns null for a missing key', async () => {
    const redis = connected();
    await redis.hsetWithTtl('h', { a: '1', stale: 'x' }, 60_000);

    await redis.hsetWithTtl('h', { a: '2' }, 60_000);

    await expect(redis.hgetall('h')).resolves.toEqual({ a: '2' });
    expect(await redis.getClient().pttl('h')).toBeGreaterThan(0);
    await expect(redis.hgetall('nope')).resolves.toBeNull();
    await expect(down().hsetWithTtl('h', { a: '1' }, 1000)).resolves.toBe(false);

    // a failing queued command is surfaced (the caller then falls back), not swallowed
    const failing = createMockRedisService();
    jest.spyOn(failing.getClient(), 'multi').mockReturnValue({
      del: () => ({
        hset: () => ({
          pexpire: () => ({
            exec: async () => [
              [null, 1],
              [new Error('OOM'), null],
            ],
          }),
        }),
      }),
    } as never);
    await expect(failing.hsetWithTtl('h', { a: '1' }, 1000)).rejects.toThrow('OOM');
    await expect(down().hgetall('h')).resolves.toBeNull();
  });
});

describe('RedisService.onModuleInit options', () => {
  it('passes commandTimeout from REDIS_COMMAND_TIMEOUT_MS (default 2000) to the client', async () => {
    jest.resetModules();
    const ctor = jest.fn().mockImplementation(() => ({
      on: jest.fn(),
      connect: jest.fn().mockResolvedValue(undefined),
      quit: jest.fn(),
    }));
    jest.doMock('ioredis', () => ({ __esModule: true, default: ctor }));
    const { RedisService: Fresh } = await import('./redis.service');

    await new Fresh({ get: () => undefined } as any).onModuleInit();
    await new Fresh({
      get: (k: string) => (k === 'REDIS_COMMAND_TIMEOUT_MS' ? '750' : undefined),
    } as any).onModuleInit();

    expect(ctor.mock.calls[0]![1]).toMatchObject({ commandTimeout: 2000 });
    expect(ctor.mock.calls[1]![1]).toMatchObject({ commandTimeout: 750 });
    jest.dontMock('ioredis');
  });
});
