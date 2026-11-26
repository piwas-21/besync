/**
 * Redis storage for the global per-IP throttler (@nestjs/throttler)
 *
 * The throttler's default storage lives in process memory, so with N instances behind a load
 * balancer every IP would get N times the configured limit. This storage keeps the hit counter in
 * Redis instead: one counter key per throttler bucket (fixed window, expiry set atomically with the
 * first hit) plus a block key once the limit is exceeded. Without Redis (not configured, or
 * unreachable) it falls back to the throttler's in-memory storage, so limits still hold per
 * instance and requests are never refused because Redis is down.
 *
 * @module Common/Redis
 */

import { Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { ThrottlerStorage, ThrottlerStorageService } from '@nestjs/throttler';
import { createFallbackWarner } from './fallback-warning';
import { RedisService } from './redis.service';

type ThrottlerStorageRecord = Awaited<ReturnType<ThrottlerStorage['increment']>>;

const KEY_PREFIX = 'throttle:';

/**
 * KEYS[1] hit counter, KEYS[2] block marker; ARGV: window (ms), limit, block duration (ms).
 * While blocked, hits are not counted. Returns {totalHits, windowTtlMs, blocked (0/1), blockTtlMs}.
 */
export const THROTTLER_INCREMENT_SCRIPT = `
if redis.call('EXISTS', KEYS[2]) == 1 then
  local current = tonumber(redis.call('GET', KEYS[1])) or 0
  return {current, redis.call('PTTL', KEYS[1]), 1, redis.call('PTTL', KEYS[2])}
end
local hits = redis.call('INCR', KEYS[1])
if hits == 1 or redis.call('PTTL', KEYS[1]) < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
end
if hits > tonumber(ARGV[2]) then
  redis.call('SET', KEYS[2], '1', 'PX', ARGV[3])
  return {hits, redis.call('PTTL', KEYS[1]), 1, tonumber(ARGV[3])}
end
return {hits, redis.call('PTTL', KEYS[1]), 0, 0}
`;

const toSeconds = (ms: number) => Math.max(0, Math.ceil(Number(ms) / 1000));

@Injectable()
export class RedisThrottlerStorage implements ThrottlerStorage, OnApplicationShutdown {
  private readonly logger = new Logger(RedisThrottlerStorage.name);
  private readonly fallback = new ThrottlerStorageService();
  private readonly warnFallback = createFallbackWarner(this.logger, 'the per-IP throttler');

  constructor(private readonly redis: RedisService) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string
  ): Promise<ThrottlerStorageRecord> {
    if (this.redis.isConnected()) {
      try {
        const base = `${KEY_PREFIX}${throttlerName}:${key}`;
        const reply = await this.redis.runScript<Array<number | string>>(
          THROTTLER_INCREMENT_SCRIPT,
          [`${base}:hits`, `${base}:block`],
          [ttl, limit, blockDuration]
        );
        if (reply) {
          const [totalHits, windowTtl, blocked, blockTtl] = reply.map(Number) as [
            number,
            number,
            number,
            number,
          ];
          return {
            totalHits,
            timeToExpire: toSeconds(windowTtl),
            isBlocked: blocked === 1,
            timeToBlockExpire: toSeconds(blockTtl),
          };
        }
      } catch (error) {
        this.logger.error('Redis throttler failed, using in-memory fallback', error);
      }
    }
    this.warnFallback();
    return this.fallback.increment(key, ttl, limit, blockDuration, throttlerName);
  }

  onApplicationShutdown(): void {
    this.fallback.onApplicationShutdown();
  }
}
