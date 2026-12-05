/**
 * Redis Service
 *
 * Redis client wrapper for NestJS with connection management
 *
 * @module Common/Redis
 */

import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { redisRetryDelayMs, resolveRedisCommandTimeoutMs, resolveRedisUrl } from './redis-config';
import { asPromise } from '../async/as-promise';

/** INCR the key and set its expiry when it was just created, atomically. */
export const INCR_WITH_TTL_SCRIPT = `
local value = redis.call('INCR', KEYS[1])
if value == 1 or redis.call('TTL', KEYS[1]) == -1 then
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1]))
end
return value
`;

const DEFAULT_REDIS_URL = 'redis://localhost:6379';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client!: Redis;

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit() {
    const redisUrl =
      resolveRedisUrl({ REDIS_URL: this.configService.get<string>('REDIS_URL') }) ??
      DEFAULT_REDIS_URL;

    this.client = new Redis(redisUrl, {
      // A command that takes longer is rejected: a slow Redis must not stall callers (or DB transactions).
      commandTimeout: resolveRedisCommandTimeoutMs(
        this.configService.get<string>('REDIS_COMMAND_TIMEOUT_MS')
      ),
      // Production: keep reconnecting (capped backoff) so a Redis restart does not leave this
      // instance on in-memory fallbacks until it is restarted itself.
      retryStrategy: (times) => {
        const delay = redisRetryDelayMs(times, process.env);
        if (delay === null) this.logger.error('Redis connection failed after 3 retries');
        return delay;
      },
      lazyConnect: true,
    });

    this.client.on('connect', () => {
      this.logger.log('Redis connected');
    });

    this.client.on('error', (err) => {
      this.logger.error('Redis error', err);
    });

    try {
      await this.client.connect();
    } catch (error) {
      this.logger.warn('Redis connection failed, token blacklist will be disabled');
    }
  }

  async onModuleDestroy() {
    if (this.client) {
      await this.client.quit();
    }
  }

  /**
   * Get the Redis client instance
   */
  getClient(): Redis {
    return this.client;
  }

  /**
   * Check if Redis is connected
   */
  isConnected(): boolean {
    return this.client?.status === 'ready';
  }

  /**
   * Set a key with optional expiration (in seconds)
   */
  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (!this.isConnected()) return;

    if (ttlSeconds) {
      await this.client.setex(key, ttlSeconds, value);
    } else {
      await this.client.set(key, value);
    }
  }

  /**
   * Get a value by key
   */
  get(key: string): Promise<string | null> {
    if (!this.isConnected()) return Promise.resolve(null);
    return asPromise(() => this.client.get(key));
  }

  /**
   * Delete a key
   */
  async del(key: string): Promise<void> {
    if (!this.isConnected()) return;
    await this.client.del(key);
  }

  /**
   * Atomically increment a counter; the expiry is set when the counter is created
   * (fixed window). Returns the new value, or null when Redis is not connected.
   */
  async incrWithTtl(key: string, ttlSeconds: number): Promise<number | null> {
    if (!this.isConnected()) return null;
    // One Lua script = one atomic step: a crash or disconnect between INCR and EXPIRE can
    // never leave a counter without an expiry (which would lock an account forever).
    const value = await this.client.eval(INCR_WITH_TTL_SCRIPT, 1, key, String(ttlSeconds));
    return Number(value);
  }

  /**
   * Remaining time to live in seconds; -2 when the key does not exist or Redis is not connected.
   */
  ttl(key: string): Promise<number> {
    if (!this.isConnected()) return Promise.resolve(-2);
    return asPromise(() => this.client.ttl(key));
  }

  /**
   * Check if a key exists
   */
  async exists(key: string): Promise<boolean> {
    if (!this.isConnected()) return false;
    return (await this.client.exists(key)) === 1;
  }

  /**
   * Run a Lua script atomically. Returns null when Redis is not connected (the caller then
   * uses its in-memory fallback); a Redis error is thrown.
   */
  async runScript<T = unknown>(
    script: string,
    keys: readonly string[],
    args: ReadonlyArray<string | number>
  ): Promise<T | null> {
    if (!this.isConnected()) return null;
    const result = await this.client.eval(script, keys.length, ...keys, ...args.map(String));
    return result as T;
  }

  /** Add or re-score one sorted-set member. Returns false when Redis is not connected. */
  async zadd(key: string, score: number, member: string): Promise<boolean> {
    if (!this.isConnected()) return false;
    await this.client.zadd(key, score, member);
    return true;
  }

  /** Remove sorted-set members. Returns false when Redis is not connected. */
  async zrem(key: string, ...members: string[]): Promise<boolean> {
    if (!this.isConnected()) return false;
    if (members.length > 0) await this.client.zrem(key, ...members);
    return true;
  }

  /** Create or overwrite a hash together with its expiry, in one MULTI. False when not connected. */
  async hsetWithTtl(key: string, fields: Record<string, string>, ttlMs: number): Promise<boolean> {
    if (!this.isConnected()) return false;
    const results = await this.client.multi().del(key).hset(key, fields).pexpire(key, ttlMs).exec();
    // exec() resolves even when one queued command failed: surface that, a record without
    // its expiry would live forever
    const failed = results?.find(([error]) => error);
    if (failed?.[0]) throw failed[0];
    return true;
  }

  /**
   * Set `key` only when it does not exist yet (SET NX PX): true when this call created it, false
   * when it was already there, null when Redis is not connected.
   */
  async setIfAbsent(key: string, value: string, ttlMs: number): Promise<boolean | null> {
    if (!this.isConnected()) return null;
    const reply = await this.client.set(key, value, 'PX', ttlMs, 'NX');
    return reply === 'OK';
  }

  /** All fields of a hash; null when the key is missing or Redis is not connected. */
  async hgetall(key: string): Promise<Record<string, string> | null> {
    if (!this.isConnected()) return null;
    const fields = await this.client.hgetall(key);
    return Object.keys(fields).length > 0 ? fields : null;
  }
}
