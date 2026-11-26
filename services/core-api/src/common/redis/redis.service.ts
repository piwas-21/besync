/**
 * Redis Service
 *
 * Redis client wrapper for NestJS with connection management
 *
 * @module Common/Redis
 */

import {
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

/** INCR the key and set its expiry when it was just created, atomically. */
export const INCR_WITH_TTL_SCRIPT = `
local value = redis.call('INCR', KEYS[1])
if value == 1 or redis.call('TTL', KEYS[1]) == -1 then
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1]))
end
return value
`;

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client!: Redis;

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit() {
    const redisUrl = this.configService.get<string>(
      'REDIS_URL',
      'redis://localhost:6379',
    );

    this.client = new Redis(redisUrl, {
      retryStrategy: (times) => {
        if (times > 3) {
          this.logger.error('Redis connection failed after 3 retries');
          return null;
        }
        return Math.min(times * 100, 3000);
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
  async get(key: string): Promise<string | null> {
    if (!this.isConnected()) return null;
    return this.client.get(key);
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
  async ttl(key: string): Promise<number> {
    if (!this.isConnected()) return -2;
    return this.client.ttl(key);
  }

  /**
   * Check if a key exists
   */
  async exists(key: string): Promise<boolean> {
    if (!this.isConnected()) return false;
    return (await this.client.exists(key)) === 1;
  }
}
