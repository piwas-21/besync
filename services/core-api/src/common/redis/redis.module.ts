/**
 * Redis Module
 *
 * Provides Redis connectivity, the token blacklist, per-account login backoff and the shared
 * building blocks that make several API instances safe to run side by side: cross-instance
 * rate-limit windows, short-lived record store, delayed queue, and the pub/sub connections /
 * event bus used by the Socket.IO adapter and cross-instance events.
 *
 * @module Common/Redis
 */

import { Global, Module } from '@nestjs/common';
import { RedisService } from './redis.service';
import { TokenBlacklistService } from './token-blacklist.service';
import { LoginBackoffService } from './login-backoff.service';
import { SlidingWindowService } from './sliding-window.service';
import { RecordStoreService } from './record-store.service';
import { DelayedQueueService } from './delayed-queue.service';
import { ClusterRedisService } from './cluster-redis.service';
import { ClusterEventBus } from './cluster-event-bus';
import { RedisThrottlerStorage } from './redis-throttler.storage';
import { CronLockService } from './cron-lock.service';

const PROVIDERS = [
  RedisService,
  TokenBlacklistService,
  LoginBackoffService,
  SlidingWindowService,
  RecordStoreService,
  DelayedQueueService,
  ClusterRedisService,
  ClusterEventBus,
  RedisThrottlerStorage,
  CronLockService,
];

@Global()
@Module({
  providers: PROVIDERS,
  exports: PROVIDERS,
})
export class RedisModule {}
