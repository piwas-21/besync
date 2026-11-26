/**
 * RedisModule wiring: the cross-instance building blocks resolve through Nest DI, and the event
 * services get the shared cluster bus (not a private one).
 */

import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { getStorageToken, ThrottlerModule } from '@nestjs/throttler';
import { RedisModule } from './redis.module';
import { ClusterEventBus } from './cluster-event-bus';
import { ClusterRedisService } from './cluster-redis.service';
import { DelayedQueueService } from './delayed-queue.service';
import { RecordStoreService } from './record-store.service';
import { RedisService } from './redis.service';
import { RedisThrottlerStorage } from './redis-throttler.storage';
import { SlidingWindowService } from './sliding-window.service';
import { SafetyEventsService } from '../../domains/safety/services/safety-events.service';
import { SessionEventsService } from '../../domains/identity/services/session-events.service';

@Module({ providers: [SafetyEventsService, SessionEventsService] })
class ConsumerModule {}

describe('RedisModule', () => {
  const build = async (redisUrl?: string) =>
    Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          ignoreEnvVars: true,
          load: [() => (redisUrl ? { REDIS_URL: redisUrl } : {})],
        }),
        RedisModule,
        ConsumerModule,
      ],
    }).compile();

  it('provides every shared building block globally', async () => {
    const moduleRef = await build();

    for (const token of [
      RedisService,
      SlidingWindowService,
      RecordStoreService,
      DelayedQueueService,
      ClusterRedisService,
      ClusterEventBus,
    ]) {
      expect(moduleRef.get(token, { strict: false })).toBeInstanceOf(token);
    }
  });

  it('the safety and session event services share the one cluster event bus', async () => {
    const moduleRef = await build();
    const bus = moduleRef.get(ClusterEventBus, { strict: false });

    expect((moduleRef.get(SafetyEventsService) as any).bus).toBe(bus);
    expect((moduleRef.get(SessionEventsService) as any).bus).toBe(bus);
  });

  it('the global throttler can be given the Redis storage through DI (as AppModule does)', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, ignoreEnvVars: true }),
        ThrottlerModule.forRootAsync({
          inject: [RedisThrottlerStorage],
          useFactory: (storage: RedisThrottlerStorage) => ({
            throttlers: [{ ttl: 1000, limit: 3 }],
            storage,
          }),
        }),
        RedisModule,
      ],
    }).compile();

    const storage = moduleRef.get(getStorageToken(), { strict: false });

    expect(storage).toBeInstanceOf(RedisThrottlerStorage);
    expect(storage).toBe(moduleRef.get(RedisThrottlerStorage, { strict: false }));
    // it is a real provider, so Nest runs its shutdown hook (clears the fallback timers)
    const shutdown = jest.spyOn(storage as RedisThrottlerStorage, 'onApplicationShutdown');
    await moduleRef.close();
    expect(shutdown).toHaveBeenCalled(); // (once per registration of the shared instance; idempotent)
  });

  it('cluster mode follows REDIS_URL', async () => {
    const without = (await build()).get(ClusterRedisService, { strict: false });
    const withUrl = (await build('redis://redis.invalid:6379')).get(ClusterRedisService, {
      strict: false,
    });

    expect(without.isEnabled()).toBe(false);
    expect(without.getClients()).toBeNull();
    expect(withUrl.isEnabled()).toBe(true);
  });
});
