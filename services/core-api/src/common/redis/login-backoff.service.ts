/**
 * Login Backoff Service
 *
 * Brute-force protection for password login that an attacker cannot turn into a lockout of
 * somebody else's account:
 *
 *  - PAIR lock: failures are counted per (normalised email, client IP). The 5th failure inside
 *    15 minutes locks that pair for 15 minutes; each further lockout inside 24 hours doubles it
 *    (15m, 30m, 1h, ... capped at 24h). An attacker locks only their own IP out; the account
 *    owner, signing in from another address, is unaffected.
 *  - EMAIL-WIDE guard: at least 50 failures AND at least 20 distinct failing IPs inside one hour
 *    lock the email for 15 minutes (no escalation). Against distributed guessing only; a handful
 *    of attacker IPs can never trigger it.
 *  - A successful login clears the pair's counters. A successful password reset (proof of
 *    ownership) clears every lock and counter of that email, for all IPs.
 *
 * `assertLoginAllowed` runs before the account lookup and counts unknown emails too, so it
 * reveals nothing about which accounts exist. `consume` is a plain fixed-window limiter (reset /
 * verification mails per address, answered silently).
 *
 * State lives in Redis (keys use a hash of the identifier, never the email or IP). If Redis is
 * not connected an in-memory store takes over so the limits still hold per instance.
 *
 * @module Common/Redis
 */

import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import * as crypto from 'crypto';
import { RedisService } from './redis.service';

export interface BackoffPolicy {
  maxFailures: number;
  windowSeconds: number;
  baseLockSeconds: number;
  maxLockSeconds: number;
}

const DAY_SECONDS = 24 * 60 * 60;

/** Per (email, IP): 5 failures / 15 min -> 15 min lock, doubling per repeat, max 24h. */
export const PAIR_POLICY: BackoffPolicy = {
  maxFailures: 5,
  windowSeconds: 15 * 60,
  baseLockSeconds: 15 * 60,
  maxLockSeconds: DAY_SECONDS,
};

/**
 * Email-wide guard against distributed guessing. Deliberately hard to trigger, so a handful of
 * attacker IPs can never lock the owner out: it needs BOTH at least 50 failures AND at least 20
 * distinct failing IPs inside one hour. The lock is short (15 minutes) and does not escalate.
 */
export const EMAIL_WIDE = {
  minFailures: 50,
  minDistinctIps: 20,
  windowSeconds: 60 * 60,
  lockSeconds: 15 * 60,
};

// Kept for existing callers / specs
export const LOGIN_MAX_FAILURES = PAIR_POLICY.maxFailures;
export const LOGIN_FAILURE_WINDOW_SECONDS = PAIR_POLICY.windowSeconds;
export const LOGIN_BASE_LOCK_SECONDS = PAIR_POLICY.baseLockSeconds;
export const LOGIN_MAX_LOCK_SECONDS = PAIR_POLICY.maxLockSeconds;

/** How long the escalation level is remembered after a lockout. */
const LEVEL_MEMORY_SECONDS = DAY_SECONDS;
/** Lives longer than any lock, so a cleared generation never resurrects an old lock. */
const GENERATION_TTL_SECONDS = 2 * DAY_SECONDS;

const PAIR_SCOPE = 'login';
const EMAIL_SCOPE = 'login-email';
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

  // ============================================
  // PASSWORD LOGIN
  // ============================================

  /** Throws 429 while the (email, IP) pair or the email as a whole is locked. */
  async assertLoginAllowed(email: string, ip: string): Promise<void> {
    await this.assertNotLocked(PAIR_SCOPE, await this.pairId(email, ip));
    await this.assertNotLocked(EMAIL_SCOPE, email);
  }

  async recordLoginFailure(email: string, ip: string): Promise<void> {
    await this.recordFailure(PAIR_SCOPE, await this.pairId(email, ip), PAIR_POLICY);
    await this.recordEmailWideFailure(email, ip);
  }

  /** Counts the failure and the number of DISTINCT failing IPs; locks only above both thresholds. */
  private async recordEmailWideFailure(email: string, ip: string): Promise<void> {
    const { windowSeconds } = EMAIL_WIDE;
    const failures = await this.incr(this.key(EMAIL_SCOPE, email, 'fail'), windowSeconds);

    // First failure from this IP inside the window? (the marker's creation is the signal)
    // (the marker id carries the IP epoch, so resetting the epoch forgets every marker at once)
    const epoch = await this.read(this.key('ipepoch', email, 'epoch'));
    const markerId = `${await this.pairId(email, ip)}|${epoch}`;
    const isNewIp = (await this.incr(this.key(EMAIL_SCOPE, markerId, 'ip'), windowSeconds)) === 1;
    const ipsKey = this.key(EMAIL_SCOPE, email, 'ips');
    const distinctIps = isNewIp ? await this.incr(ipsKey, windowSeconds) : await this.read(ipsKey);

    if (failures >= EMAIL_WIDE.minFailures && distinctIps >= EMAIL_WIDE.minDistinctIps) {
      await this.set(this.key(EMAIL_SCOPE, email, 'lock'), EMAIL_WIDE.lockSeconds);
      await this.resetEmailWideCounters(email);
      this.logger.warn(
        `Email-wide login lockout for ${EMAIL_WIDE.lockSeconds}s (${failures} failures from ${distinctIps} IPs)`,
      );
    }
  }

  /**
   * Forget the email-wide failure count, the distinct-IP count AND the per-IP markers behind it.
   * The markers are not enumerable, so they are orphaned by bumping the email's IP epoch (kept
   * longer than the window, so an old marker can never be reached again).
   */
  private async resetEmailWideCounters(email: string): Promise<void> {
    await this.del(this.key(EMAIL_SCOPE, email, 'fail'));
    await this.del(this.key(EMAIL_SCOPE, email, 'ips'));
    await this.incr(this.key('ipepoch', email, 'epoch'), 2 * EMAIL_WIDE.windowSeconds);
  }

  /** Clears this pair's counters (the email-wide counter simply ages out). */
  async recordLoginSuccess(email: string, ip: string): Promise<void> {
    await this.reset(PAIR_SCOPE, await this.pairId(email, ip));
  }

  /**
   * Proof of ownership (password reset): drop every lock and counter of the email, for every
   * IP. Pair keys carry a per-email generation, so bumping it orphans all of them at once.
   */
  async clearLoginState(email: string): Promise<void> {
    await this.incr(this.key('gen', email, 'gen'), GENERATION_TTL_SECONDS);
    await this.resetEmailWideCounters(email);
    await this.del(this.key(EMAIL_SCOPE, email, 'lock'));
  }

  // ============================================
  // PRIMITIVES
  // ============================================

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

  /** Count a failed attempt; locks the identifier when the policy threshold is reached. */
  async recordFailure(
    scope: string,
    identifier: string,
    policy: BackoffPolicy = PAIR_POLICY,
  ): Promise<void> {
    const failKey = this.key(scope, identifier, 'fail');
    const failures = await this.incr(failKey, policy.windowSeconds);
    if (failures < policy.maxFailures) return;

    const level = await this.incr(this.key(scope, identifier, 'level'), LEVEL_MEMORY_SECONDS);
    const lockSeconds = Math.min(
      policy.baseLockSeconds * 2 ** Math.max(0, level - 1),
      policy.maxLockSeconds,
    );
    await this.set(this.key(scope, identifier, 'lock'), lockSeconds);
    await this.del(failKey);
    this.logger.warn(`Account lockout for ${lockSeconds}s (scope=${scope}, level=${level})`);
  }

  /** Clears the failure counter and the escalation level (the lock itself runs out). */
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

  // ============================================
  // INTERNALS
  // ============================================

  private async pairId(email: string, ip: string): Promise<string> {
    const generation = await this.read(this.key('gen', email, 'gen'));
    return `${email}|${ip}|${generation}`;
  }

  private key(scope: string, identifier: string, kind: string): string {
    const digest = crypto.createHash('sha256').update(identifier).digest('hex');
    return `${KEY_PREFIX}${scope}:${kind}:${digest}`;
  }

  private useRedis(): boolean {
    return this.redis.isConnected();
  }

  private async read(key: string): Promise<number> {
    const entry = this.memory.get(key);
    const fromMemory = entry && entry.expiresAt > Date.now() ? entry.value : 0;
    if (this.useRedis()) {
      try {
        const raw = await this.redis.get(key);
        return Math.max(fromMemory, raw === null ? 0 : Number(raw) || 0);
      } catch (error) {
        this.logger.error('Redis backoff read failed, using in-memory state', error);
      }
    }
    return fromMemory;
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
