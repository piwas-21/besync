/**
 * ClusterEventBus - events that every instance must see
 *
 * Single instance: in-process and synchronous. Cluster: published through Redis pub/sub (two
 * buses on one ioredis-mock dataset play two API instances) and delivered once per instance.
 */

import { ClusterEventBus } from './cluster-event-bus';
import { ClusterRedisClients, ClusterRedisService } from './cluster-redis.service';
import { createMockClient, MockRedisClient } from './testing/mock-redis';

/** A ClusterRedisService whose connections are mock clients on one shared dataset. */
function clusterOn(dataset: MockRedisClient): ClusterRedisService {
  const pub = Object.assign(dataset.duplicate(), { status: 'ready' });
  const sub = Object.assign(dataset.duplicate(), { status: 'ready' });
  const clients = { pub, sub } as unknown as ClusterRedisClients;
  return { getClients: () => clients } as unknown as ClusterRedisService;
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 20));

describe('ClusterEventBus', () => {
  describe('single instance (no REDIS_URL)', () => {
    it('delivers synchronously to every subscriber of the channel only', () => {
      const bus = new ClusterEventBus();
      const first = jest.fn();
      const second = jest.fn();
      const other = jest.fn();
      bus.subscribe('chan', first);
      bus.subscribe('chan', second);
      bus.subscribe('else', other);

      bus.publish('chan', { userId: 'u1' });

      expect(first).toHaveBeenCalledWith({ userId: 'u1' });
      expect(second).toHaveBeenCalledWith({ userId: 'u1' });
      expect(other).not.toHaveBeenCalled();
    });

    it('is the behaviour when the cluster service reports no Redis', () => {
      const bus = new ClusterEventBus({ getClients: () => null } as unknown as ClusterRedisService);
      const handler = jest.fn();
      bus.subscribe('chan', handler);

      bus.publish('chan', 1);

      expect(handler).toHaveBeenCalledWith(1);
    });

    it('a throwing subscriber neither breaks the publisher nor the other subscribers', () => {
      const bus = new ClusterEventBus();
      jest.spyOn((bus as any).logger, 'error').mockImplementation(() => undefined);
      const ok = jest.fn();
      bus.subscribe('chan', () => {
        throw new Error('boom');
      });
      bus.subscribe('chan', ok);

      expect(() => bus.publish('chan', 1)).not.toThrow();
      expect(ok).toHaveBeenCalledWith(1);
    });
  });

  describe('cluster (REDIS_URL set)', () => {
    it('an event published on instance A reaches the subscriber on instance B', async () => {
      const dataset = createMockClient();
      const a = new ClusterEventBus(clusterOn(dataset));
      const b = new ClusterEventBus(clusterOn(dataset));
      const onB = jest.fn();
      b.subscribe('safety.user_restricted', onB);
      await tick();

      a.publish('safety.user_restricted', { userId: 'u9', status: 'BANNED' });
      await tick();

      expect(onB).toHaveBeenCalledTimes(1);
      expect(onB).toHaveBeenCalledWith({ userId: 'u9', status: 'BANNED' });
    });

    it('every instance, the publisher included, handles the event exactly once', async () => {
      const dataset = createMockClient();
      const a = new ClusterEventBus(clusterOn(dataset));
      const b = new ClusterEventBus(clusterOn(dataset));
      const onA = jest.fn();
      const onB = jest.fn();
      a.subscribe('chan', onA);
      b.subscribe('chan', onB);
      await tick();

      a.publish('chan', 'x');
      await tick();

      expect(onA).toHaveBeenCalledTimes(1);
      expect(onB).toHaveBeenCalledTimes(1);
    });

    it('does not run the handler synchronously: it waits for the event to come back through Redis', async () => {
      const dataset = createMockClient();
      const bus = new ClusterEventBus(clusterOn(dataset));
      const handler = jest.fn();
      bus.subscribe('chan', handler);
      await tick();

      bus.publish('chan', 1);

      expect(handler).not.toHaveBeenCalled();
      await tick();
      expect(handler).toHaveBeenCalledTimes(1);
    });

    it('ignores messages on channels that are not bus channels (the Socket.IO adapter shares the connection)', async () => {
      const dataset = createMockClient();
      const cluster = clusterOn(dataset);
      const bus = new ClusterEventBus(cluster);
      const handler = jest.fn();
      bus.subscribe('chan', handler);
      await tick();

      await cluster.getClients()!.pub.publish('socket.io#/chat#', 'not json');
      await tick();

      expect(handler).not.toHaveBeenCalled();
    });

    it('falls back to this instance when publishing through Redis fails', async () => {
      const dataset = createMockClient();
      const cluster = clusterOn(dataset);
      jest.spyOn(cluster.getClients()!.pub, 'publish').mockRejectedValue(new Error('READONLY'));
      const bus = new ClusterEventBus(cluster);
      jest.spyOn((bus as any).logger, 'error').mockImplementation(() => undefined);
      const handler = jest.fn();
      bus.subscribe('chan', handler);

      bus.publish('chan', 7);
      await tick();

      expect(handler).toHaveBeenCalledWith(7);
      expect(handler).toHaveBeenCalledTimes(1);
    });

    describe('Redis connection down at publish time', () => {
      const setUp = async () => {
        const dataset = createMockClient();
        const clusterA = clusterOn(dataset);
        const a = new ClusterEventBus(clusterA);
        const b = new ClusterEventBus(clusterOn(dataset));
        const onA = jest.fn();
        const onB = jest.fn();
        a.subscribe('chan', onA);
        b.subscribe('chan', onB);
        await tick();
        jest.spyOn((a as any).logger, 'warn').mockImplementation(() => undefined);
        return { a, onA, onB, pubA: clusterA.getClients()!.pub as unknown as { status: string } };
      };

      it('handles the event on this instance at once, and the other instances get it once Redis is back', async () => {
        const { a, onA, onB, pubA } = await setUp();
        pubA.status = 'reconnecting';

        a.publish('chan', 'ban');

        expect(onA).toHaveBeenCalledTimes(1); // synchronously, no waiting for Redis
        await tick(); // the (queued) message reaches Redis
        expect(onB).toHaveBeenCalledWith('ban');
      });

      it('the sender does not handle its own queued event a second time', async () => {
        const { a, onA, pubA } = await setUp();
        pubA.status = 'reconnecting';

        a.publish('chan', 'ban');
        await tick();

        expect(onA).toHaveBeenCalledTimes(1);
      });

      it('publisher ready but subscriber reconnecting: the local sockets are still handled, exactly once', async () => {
        const dataset = createMockClient();
        const clusterA = clusterOn(dataset);
        const a = new ClusterEventBus(clusterA);
        const b = new ClusterEventBus(clusterOn(dataset));
        const onA = jest.fn();
        const onB = jest.fn();
        a.subscribe('chan', onA);
        b.subscribe('chan', onB);
        await tick();
        jest.spyOn((a as any).logger, 'warn').mockImplementation(() => undefined);
        (clusterA.getClients()!.sub as unknown as { status: string }).status = 'reconnecting';

        a.publish('chan', 'ban');

        expect(onA).toHaveBeenCalledTimes(1); // at once, not waiting for a copy that cannot arrive
        await tick();
        expect(onA).toHaveBeenCalledTimes(1); // and its own copy is ignored
        expect(onB).toHaveBeenCalledWith('ban'); // the other instance still gets it
      });
    });

    describe('subscribe retry', () => {
      beforeEach(() => jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] }));
      afterEach(() => jest.useRealTimers());

      it('retries a failed SUBSCRIBE with a growing delay until it goes through', async () => {
        const dataset = createMockClient();
        const cluster = clusterOn(dataset);
        const sub = cluster.getClients()!.sub;
        const subscribe = jest
          .spyOn(sub, 'subscribe')
          .mockRejectedValueOnce(new Error('down'))
          .mockRejectedValueOnce(new Error('down'))
          .mockResolvedValue(1 as never);
        const bus = new ClusterEventBus(cluster);
        jest.spyOn((bus as any).logger, 'error').mockImplementation(() => undefined);

        bus.subscribe('chan', jest.fn());
        await Promise.resolve();
        await Promise.resolve();
        expect(subscribe).toHaveBeenCalledTimes(1);

        jest.advanceTimersByTime(1000); // first retry after 1 s
        await Promise.resolve();
        await Promise.resolve();
        expect(subscribe).toHaveBeenCalledTimes(2);

        jest.advanceTimersByTime(1999); // second retry needs 2 s
        expect(subscribe).toHaveBeenCalledTimes(2);
        jest.advanceTimersByTime(1);
        await Promise.resolve();
        expect(subscribe).toHaveBeenCalledTimes(3);
        expect(subscribe).toHaveBeenLastCalledWith('besync:bus:chan');
      });
    });
  });
});
