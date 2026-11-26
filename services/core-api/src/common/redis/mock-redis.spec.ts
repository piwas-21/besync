/**
 * The Redis test double itself: two "instances" must see one dataset (the premise of every
 * multi-instance spec) and a disconnected service must report so.
 */

import {
  connectSecondInstance,
  createDisconnectedRedisService,
  createMockRedisService,
} from './testing/mock-redis';

describe('mock Redis helpers', () => {
  it('keeps the mock client through onModuleInit/onModuleDestroy (no real connection)', async () => {
    const service = createMockRedisService();
    const client = service.getClient();

    await service.onModuleInit();
    expect(service.getClient()).toBe(client);

    await service.onModuleDestroy();
    expect(service.getClient()).toBe(client);
  });

  it('a disconnected service stays disconnected through onModuleInit', async () => {
    const service = createDisconnectedRedisService();
    const client = service.getClient();

    await service.onModuleInit();

    expect(service.getClient()).toBe(client);
    expect(client.status).toBe('end');
  });

  it('instances created from the same mock share one dataset', async () => {
    const a = createMockRedisService();
    const b = connectSecondInstance(a);

    await a.set('shared', 'value');

    await expect(b.get('shared')).resolves.toBe('value');
  });

  it('an independent mock does not see the data', async () => {
    const a = createMockRedisService();
    const other = createMockRedisService();

    await a.set('only-a', '1');

    await expect(other.get('only-a')).resolves.toBeNull();
  });

  it('the disconnected service reports it and returns neutral values', async () => {
    const down = createDisconnectedRedisService();

    expect(down.isConnected()).toBe(false);
    await expect(down.get('k')).resolves.toBeNull();
    await expect(down.runScript('return 1', [], [])).resolves.toBeNull();
  });
});
