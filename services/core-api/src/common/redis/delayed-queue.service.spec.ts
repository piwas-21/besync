/**
 * DelayedQueueService - persistent "do this at time T" entries, claimed by exactly one instance
 */

import { DelayedQueueService } from './delayed-queue.service';
import {
  connectSecondInstance,
  createDisconnectedRedisService,
  createMockRedisService,
} from './testing/mock-redis';

const QUEUE = 'test-queue';
const LEASE = 60_000;

describe('DelayedQueueService', () => {
  describe.each([
    ['Redis', () => createMockRedisService()],
    ['in-process fallback (Redis down)', () => createDisconnectedRedisService()],
  ])('backed by %s', (_label, makeRedis) => {
    let queue: DelayedQueueService;

    beforeEach(() => {
      queue = new DelayedQueueService(makeRedis());
    });

    it('hands out an entry only once it is due', async () => {
      await queue.schedule(QUEUE, 'a', 1000);

      await expect(queue.claimDue(QUEUE, 10, LEASE, 999)).resolves.toEqual([]);
      await expect(queue.claimDue(QUEUE, 10, LEASE, 1000)).resolves.toEqual(['a']);
    });

    it('returns due entries oldest first, at most `limit` per claim', async () => {
      await queue.schedule(QUEUE, 'late', 300);
      await queue.schedule(QUEUE, 'early', 100);
      await queue.schedule(QUEUE, 'mid', 200);

      await expect(queue.claimDue(QUEUE, 2, LEASE, 1000)).resolves.toEqual(['early', 'mid']);
      await expect(queue.claimDue(QUEUE, 2, LEASE, 1000)).resolves.toEqual(['late']);
    });

    it('a claimed entry is not handed out again until its lease runs out (crash recovery)', async () => {
      await queue.schedule(QUEUE, 'a', 100);
      await queue.claimDue(QUEUE, 10, LEASE, 1000);

      await expect(queue.claimDue(QUEUE, 10, LEASE, 1000 + LEASE - 1)).resolves.toEqual([]);
      await expect(queue.claimDue(QUEUE, 10, LEASE, 1000 + LEASE)).resolves.toEqual(['a']);
    });

    it('an acknowledged entry never comes back', async () => {
      await queue.schedule(QUEUE, 'a', 100);
      await queue.schedule(QUEUE, 'b', 100);
      await queue.claimDue(QUEUE, 10, LEASE, 1000);

      await queue.ack(QUEUE, ['a']);

      await expect(queue.claimDue(QUEUE, 10, LEASE, 1000 + LEASE)).resolves.toEqual(['b']);
      await queue.ack(QUEUE, ['b']);
      await expect(queue.claimDue(QUEUE, 10, LEASE, 1000 + 10 * LEASE)).resolves.toEqual([]);
    });

    it('keeps queues apart and ack of nothing is a no-op', async () => {
      await queue.schedule('one', 'a', 100);

      await expect(queue.claimDue('two', 10, LEASE, 1000)).resolves.toEqual([]);
      await expect(queue.ack('one', [])).resolves.toBeUndefined();
      await expect(queue.claimDue('one', 10, LEASE, 1000)).resolves.toEqual(['a']);
    });
  });

  describe('across instances (restart safe, exactly-one claim)', () => {
    it('an entry scheduled by one instance is claimed by only one of two polling instances', async () => {
      const redisA = createMockRedisService();
      const a = new DelayedQueueService(redisA);
      const b = new DelayedQueueService(connectSecondInstance(redisA));
      await a.schedule(QUEUE, 'x', 100);
      await a.schedule(QUEUE, 'y', 100);

      const [fromA, fromB] = await Promise.all([
        a.claimDue(QUEUE, 10, LEASE, 1000),
        b.claimDue(QUEUE, 10, LEASE, 1000),
      ]);

      expect([...fromA, ...fromB].sort()).toEqual(['x', 'y']);
    });

    it('survives a restart: a fresh service on the same Redis still sees the entry', async () => {
      const redis = createMockRedisService();
      await new DelayedQueueService(redis).schedule(QUEUE, 'x', 100);

      const afterRestart = new DelayedQueueService(redis);

      await expect(afterRestart.claimDue(QUEUE, 10, LEASE, 1000)).resolves.toEqual(['x']);
    });
  });

  it('keeps entries in memory while Redis fails, and still hands them out', async () => {
    const redis = createMockRedisService();
    jest.spyOn(redis, 'zadd').mockRejectedValue(new Error('READONLY'));
    jest.spyOn(redis, 'runScript').mockRejectedValue(new Error('READONLY'));
    const queue = new DelayedQueueService(redis);
    jest.spyOn((queue as any).logger, 'error').mockImplementation(() => undefined);

    await queue.schedule(QUEUE, 'a', 100);

    await expect(queue.claimDue(QUEUE, 10, LEASE, 1000)).resolves.toEqual(['a']);
  });
});
