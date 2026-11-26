/**
 * Cron Lock Service
 *
 * A lease lock so a scheduled job runs on one API instance at a time. Acquire is
 * `SET key token NX PX ttl` with a random token; release is a Lua compare-and-delete, so an
 * instance whose lease has expired (and was taken by another) can never delete the new owner's lock.
 *
 * Without Redis (not configured or unreachable) an in-process map with the same semantics takes
 * over: a single instance behaves as before, the lock is simply granted locally.
 *
 * After a successful run the lease is not deleted but shortened to CRON_LOCK_HOLD_AFTER_RUN_MS, so
 * a replica whose trigger for the same schedule fires a little later (clock skew, busy event loop)
 * still finds it held and skips. After a failed run it is released at once, so a late replica may
 * retry.
 *
 * @module Common/Redis
 */

import { randomBytes } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { createFallbackWarner } from './fallback-warning';
import { RedisService } from './redis.service';

/**
 * Lease length of a cron lock. The two daily jobs take seconds to a few minutes (the purge is
 * capped at 1000 accounts per run); 30 minutes leaves a wide margin so the lease never expires
 * mid-run, while a crashed holder blocks the next trigger for at most 30 minutes (the jobs run
 * once a day, so the lock is long gone by then).
 */
export const CRON_LOCK_TTL_MS = 30 * 60 * 1000;

/**
 * How long the lease stays held after a successful run. Covers clock skew and event-loop delay
 * between replicas firing the same daily trigger; far shorter than the 24h between runs.
 */
export const CRON_LOCK_HOLD_AFTER_RUN_MS = 5 * 60 * 1000;

const KEY_PREFIX = 'cron-lock:';

/** KEYS[1] lock, ARGV[1] token: delete only while we still own it. Returns 1 or 0. */
export const CRON_LOCK_RELEASE_SCRIPT = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0
`;

/** KEYS[1] lock, ARGV[1] token, ARGV[2] ms: reset the expiry only while we still own it. */
export const CRON_LOCK_HOLD_SCRIPT = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('PEXPIRE', KEYS[1], ARGV[2])
end
return 0
`;

export interface CronLockHandle {
  readonly name: string;
  readonly token: string;
}

export type LockedRun<T> = { acquired: true; value: T } | { acquired: false };

@Injectable()
export class CronLockService {
  private readonly logger = new Logger(CronLockService.name);
  private readonly memory = new Map<string, { token: string; expiresAt: number }>();
  private readonly warnFallback = createFallbackWarner(this.logger, 'cron job locks');

  constructor(private readonly redis: RedisService) {}

  /** The lock handle, or null when another holder has it. */
  async acquire(name: string, ttlMs: number = CRON_LOCK_TTL_MS): Promise<CronLockHandle | null> {
    const token = randomBytes(16).toString('hex');
    const key = KEY_PREFIX + name;
    if (this.redis.isConnected()) {
      try {
        const reply = await this.redis.getClient().set(key, token, 'PX', ttlMs, 'NX');
        return reply === 'OK' ? { name, token } : null;
      } catch (error) {
        this.logger.error(
          `Redis cron lock acquire failed, using in-memory fallback: ${errorName(error)}`
        );
      }
    }
    this.warnFallback();
    const held = this.memory.get(name);
    if (held && held.expiresAt > Date.now()) return null;
    this.memory.set(name, { token, expiresAt: Date.now() + ttlMs });
    return { name, token };
  }

  /**
   * Release only if the handle still owns the lock. With `holdMs` > 0 the lease is kept for that
   * long instead of deleted. Never throws.
   */
  async release(handle: CronLockHandle, holdMs = 0): Promise<void> {
    const held = this.memory.get(handle.name);
    if (held?.token === handle.token) {
      // An expired lease is not revived: Redis behaves the same (the key is gone, PEXPIRE no-ops).
      if (holdMs > 0 && held.expiresAt > Date.now()) {
        this.memory.set(handle.name, { token: handle.token, expiresAt: Date.now() + holdMs });
      } else {
        this.memory.delete(handle.name);
      }
    }
    if (!this.redis.isConnected()) return;
    const key = KEY_PREFIX + handle.name;
    try {
      if (holdMs > 0) {
        await this.redis.runScript(CRON_LOCK_HOLD_SCRIPT, [key], [handle.token, holdMs]);
      } else {
        await this.redis.runScript(CRON_LOCK_RELEASE_SCRIPT, [key], [handle.token]);
      }
    } catch (error) {
      this.logger.warn(
        `Redis cron lock release failed (it expires by itself): ${errorName(error)}`
      );
    }
  }

  /**
   * Run `task` under the lock; `{ acquired: false }` when another instance holds it. On success the
   * lease is kept for `holdAfterRunMs`; on failure it is released at once and the error rethrown.
   */
  async runExclusive<T>(
    name: string,
    task: () => Promise<T>,
    ttlMs: number = CRON_LOCK_TTL_MS,
    holdAfterRunMs: number = CRON_LOCK_HOLD_AFTER_RUN_MS
  ): Promise<LockedRun<T>> {
    const handle = await this.acquire(name, ttlMs);
    if (!handle) return { acquired: false };
    let value: T;
    try {
      value = await task();
    } catch (error) {
      await this.release(handle);
      throw error;
    }
    await this.release(handle, holdAfterRunMs);
    return { acquired: true, value };
  }
}

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : typeof error;
}
