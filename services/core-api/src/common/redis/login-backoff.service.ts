/**
 * Login Backoff Service
 *
 * Per-account brute-force protection that does not depend on the caller's IP:
 *
 *  - `recordFailure` counts failures per normalised identifier (email). The 5th failure
 *    inside the 15 minute window locks the identifier for 15 minutes; every further lockout
 *    inside 24 hours doubles that (15m, 30m, 1h, ... capped at 24h).
 *  - `assertNotLocked` throws 429 while locked. It runs before the account lookup and counts
 *    unknown emails too, so it reveals nothing about which accounts exist.
 *  - `consume` is a plain fixed-window limiter (used to cap reset / verification mails per
 *    address, answered silently).
 *
 * State lives in Redis (keys use a hash of the identifier, never the email). If Redis is not
 * connected an in-memory store takes over so the limit still holds per instance.
 *
 * @module Common/Redis
 */

import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import * as crypto from 'crypto';
import { RedisService } from './redis.service';

export const LOGIN_MAX_FAILURES = 5;
export const LOGIN_FAILURE_WINDOW_SECONDS = 15 * 60;
export const LOGIN_BASE_LOCK_SECONDS = 15 * 60;
export const LOGIN_MAX_LOCK_SECONDS = 24 * 60 * 60;
/** How long the escalation level is remembered after the last lockout. */
const LEVEL_MEMORY_SECONDS = 24 * 60 * 60;

const KEY_PREFIX = 'auth:backoff:';
const MEMORY_SWEEP_THRESHOLD = 5000;

interface MemoryEntry {
  value: number;
  expiresAt: number;
}

@Injectable()
export class LoginBackoffService {
  private readonly logger = new Logger(LoginBackoffService.name);
  private readonly memory = new Map<string, MemoryEntry>();

  constructor(private readonly redis: RedisService) {}

  /** Throws 429 while the identifier is locked out. */
  async assertNotLocked(scope: string, identifier: string): Promise<void> {
    const remaining = await this.ttl(this.key(scope, identifier, 'lock'));
    if (remaining > 0) {
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message: 'Too many failed attempts. Please try again later.',
          retryAfterSeconds: remaining,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  /** Count a failed attempt; locks the identifier when the threshold is reached. */
  async recordFailure(scope: string, identifier: string): Promise<void> {
    const failKey = this.key(scope, identifier, 'fail');
    const failures = await this.incr(failKey, LOGIN_FAILURE_WINDOW_SECONDS);
    if (failures < LOGIN_MAX_FAILURES) return;

    const level = await this.incr(this.key(scope, identifier, 'level'), LEVEL_MEMORY_SECONDS);
    const lockSeconds = Math.min(
      LOGIN_BASE_LOCK_SECONDS * 2 ** Math.max(0, level - 1),
      LOGIN_MAX_LOCK_SECONDS,
    );
    await this.set(this.key(scope, identifier, 'lock'), lockSeconds);
    await this.del(failKey);
    this.logger.warn(`Account lockout for ${lockSeconds}s (scope=${scope}, level=${level})`);
  }

  /** A successful login clears the failure counter and the escalation level. */
  async reset(scope: string, identifier: string): Promise<void> {
    await this.del(this.key(scope, identifier, 'fail'));
    await this.del(this.key(scope, identifier, 'level'));
  }

  /**
   * Fixed-window limiter: true while the identifier is within `max` calls per window.
   */
  async consume(
    scope: string,
    identifier: string,
    max: number,
    windowSeconds: number,
  ): Promise<boolean> {
    const count = await this.incr(this.key(scope, identifier, 'hit'), windowSeconds);
    return count <= max;
  }

  private key(scope: string, identifier: string, kind: string): string {
    const digest = crypto.createHash('sha256').update(identifier).digest('hex');
    return `${KEY_PREFIX}${scope}:${kind}:${digest}`;
  }

  private useRedis(): boolean {
    return this.redis.isConnected();
  }

  private async incr(key: string, ttlSeconds: number): Promise<number> {
    if (this.useRedis()) {
      try {
        const value = await this.redis.incrWithTtl(key, ttlSeconds);
        if (value !== null) return value;
      } catch (error) {
        this.logger.error('Redis backoff counter failed, using in-memory fallback', error);
      }
    }
    return this.memoryIncr(key, ttlSeconds);
  }

  private async set(key: string, ttlSeconds: number): Promise<void> {
    if (this.useRedis()) {
      try {
        await this.redis.set(key, '1', ttlSeconds);
        return;
      } catch (error) {
        this.logger.error('Redis backoff lock failed, using in-memory fallback', error);
      }
    }
    this.memory.set(key, { value: 1, expiresAt: Date.now() + ttlSeconds * 1000 });
  }

  private async del(key: string): Promise<void> {
    this.memory.delete(key);
    if (this.useRedis()) {
      try {
        await this.redis.del(key);
      } catch (error) {
        this.logger.error('Redis backoff reset failed', error);
      }
    }
  }

  /** Remaining lock time in seconds (0 when not locked). */
  private async ttl(key: string): Promise<number> {
    let remaining = 0;
    if (this.useRedis()) {
      try {
        remaining = Math.max(0, await this.redis.ttl(key));
      } catch (error) {
        this.logger.error('Redis backoff lookup failed, checking in-memory state', error);
      }
    }
    const entry = this.memory.get(key);
    if (entry && entry.expiresAt > Date.now()) {
      remaining = Math.max(remaining, Math.ceil((entry.expiresAt - Date.now()) / 1000));
    }
    return remaining;
  }

  private memoryIncr(key: string, ttlSeconds: number): number {
    const now = Date.now();
    if (this.memory.size > MEMORY_SWEEP_THRESHOLD) this.sweep(now);
    const current = this.memory.get(key);
    if (!current || current.expiresAt <= now) {
      this.memory.set(key, { value: 1, expiresAt: now + ttlSeconds * 1000 });
      return 1;
    }
    this.memory.set(key, { value: current.value + 1, expiresAt: current.expiresAt });
    return current.value + 1;
  }

  private sweep(now: number): void {
    for (const [key, entry] of this.memory) {
      if (entry.expiresAt <= now) this.memory.delete(key);
    }
  }
}
