/**
 * RedisService - atomic counter with expiry
 */

import { INCR_WITH_TTL_SCRIPT, RedisService } from './redis.service';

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
