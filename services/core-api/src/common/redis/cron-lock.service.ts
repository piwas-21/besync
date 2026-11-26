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

const KEY_PREFIX = 'cron-lock:';

/** KEYS[1] lock, ARGV[1] token: delete only while we still own it. Returns 1 or 0. */
export const CRON_LOCK_RELEASE_SCRIPT = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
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

  /** Release only if the handle still owns the lock. Never throws. */
  async release(handle: CronLockHandle): Promise<void> {
    const held = this.memory.get(handle.name);
    if (held?.token === handle.token) this.memory.delete(handle.name);
    if (!this.redis.isConnected()) return;
    try {
      await this.redis.runScript(
        CRON_LOCK_RELEASE_SCRIPT,
        [KEY_PREFIX + handle.name],
        [handle.token]
      );
    } catch (error) {
      this.logger.warn(
        `Redis cron lock release failed (it expires by itself): ${errorName(error)}`
      );
    }
  }

  /** Run `task` under the lock; `{ acquired: false }` when another instance holds it. */
  async runExclusive<T>(
    name: string,
    task: () => Promise<T>,
    ttlMs: number = CRON_LOCK_TTL_MS
  ): Promise<LockedRun<T>> {
    const handle = await this.acquire(name, ttlMs);
    if (!handle) return { acquired: false };
    try {
      return { acquired: true, value: await task() };
    } finally {
      await this.release(handle);
    }
  }
}

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : typeof error;
}
