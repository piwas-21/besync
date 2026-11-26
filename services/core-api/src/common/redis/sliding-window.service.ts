/**
 * Sliding Window Service
 *
 * Rolling-window rate limiting that holds across instances: one Redis sorted set per key (score
 * = hit time in ms, member = unique hit id). A hit is only recorded when the window has room,
 * and the trim / count / add happens in one Lua script, so parallel requests on any number of
 * instances can never overshoot the limit. A refund removes exactly the member that hit
 * recorded. Without Redis (not configured, or unreachable) the in-process
 * {@link SlidingWindowLimiter} takes over so the limits still hold per instance.
 *
 * @module Common/Redis
 */

import { Injectable, Logger } from '@nestjs/common';
import * as crypto from 'crypto';
import { RedisService } from './redis.service';
import { SlidingWindowLimiter } from './sliding-window-limiter';

const KEY_PREFIX = 'rl:';
const REDIS_TOKEN = 'r:';
const MEMORY_TOKEN = 'm:';

/**
 * KEYS[1] window key; ARGV: now (ms), window (ms), limit, unique member.
 * Returns {1, 0} when the hit was recorded, {0, retryAfterMs} when the window is full.
 */
export const SLIDING_WINDOW_CONSUME_SCRIPT = `
local now = tonumber(ARGV[1])
local ttl = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', string.format('%.0f', now - ttl))
if redis.call('ZCARD', KEYS[1]) >= limit then
  local oldest = redis.call('ZRANGE', KEYS[1], 0, 0, 'WITHSCORES')
  local retry = 0
  if oldest[2] then
    retry = tonumber(oldest[2]) + ttl - now
  end
  if retry < 0 then
    retry = 0
  end
  return {0, retry}
end
redis.call('ZADD', KEYS[1], now, ARGV[4])
redis.call('PEXPIRE', KEYS[1], ttl)
return {1, 0}
`;

export interface WindowConsumeResult {
  allowed: boolean;
  /** Milliseconds until a slot frees up (0 when allowed). */
  retryAfterMs: number;
  /** Opaque token to hand back to refund(); only set when allowed. */
  token?: string;
}

@Injectable()
export class SlidingWindowService {
  private readonly logger = new Logger(SlidingWindowService.name);
  private readonly memory = new SlidingWindowLimiter();

  constructor(private readonly redis: RedisService) {}

  /** Record one hit if the window has room. */
  async tryConsume(key: string, limit: number, ttlMs: number): Promise<WindowConsumeResult> {
    const now = Date.now();
    if (this.redis.isConnected()) {
      try {
        const member = `${now}-${crypto.randomBytes(6).toString('hex')}`;
        const reply = await this.redis.runScript<[number, number]>(
          SLIDING_WINDOW_CONSUME_SCRIPT,
          [KEY_PREFIX + key],
          [now, ttlMs, limit, member]
        );
        if (reply) {
          const [allowed, retryAfterMs] = reply.map(Number) as [number, number];
          return allowed === 1
            ? { allowed: true, retryAfterMs: 0, token: REDIS_TOKEN + member }
            : { allowed: false, retryAfterMs };
        }
      } catch (error) {
        this.logger.error('Redis rate limit failed, using in-memory fallback', error);
      }
    }
    const result = this.memory.tryConsume(key, limit, ttlMs, now);
    return result.allowed
      ? { allowed: true, retryAfterMs: 0, token: MEMORY_TOKEN + String(result.token) }
      : { allowed: false, retryAfterMs: result.retryAfterMs };
  }

  /** Give back the hit recorded under this token. Never throws. */
  async refund(key: string, token: string): Promise<void> {
    if (token.startsWith(MEMORY_TOKEN)) {
      this.memory.refund(key, Number(token.slice(MEMORY_TOKEN.length)));
      return;
    }
    if (!token.startsWith(REDIS_TOKEN)) return;
    try {
      await this.redis.zrem(KEY_PREFIX + key, token.slice(REDIS_TOKEN.length));
    } catch (error) {
      this.logger.error('Redis rate limit refund failed', error);
    }
  }
}
