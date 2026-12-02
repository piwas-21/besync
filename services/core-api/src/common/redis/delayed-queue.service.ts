/**
 * Delayed Queue Service
 *
 * "Do this at time T" entries that survive a restart and are processed by exactly one instance:
 * a Redis sorted set per queue (score = due time in ms, member = the payload string).
 *
 *  - `schedule` adds an entry.
 *  - `claimDue` atomically takes the entries that are due and pushes their score `leaseMs` into
 *    the future, so two instances polling at the same moment never get the same entry, and an
 *    entry whose worker crashed reappears once the lease runs out (at-least-once).
 *  - `ack` removes finished entries for good.
 *
 * Without Redis (not configured, or unreachable) an in-process map with the same semantics takes
 * over: single instance, and entries are lost on restart, as before.
 *
 * @module Common/Redis
 */

import { Injectable, Logger } from '@nestjs/common';
import { createFallbackWarner } from './fallback-warning';
import { RedisService } from './redis.service';

const KEY_PREFIX = 'queue:';

/**
 * KEYS[1] queue; ARGV: now (ms), max entries, lease-expiry score.
 * Returns the claimed members.
 */
export const DELAYED_QUEUE_CLAIM_SCRIPT = `
local due = redis.call('ZRANGEBYSCORE', KEYS[1], '-inf', ARGV[1], 'LIMIT', 0, tonumber(ARGV[2]))
for _, member in ipairs(due) do
  redis.call('ZADD', KEYS[1], 'XX', ARGV[3], member)
end
return due
`;

@Injectable()
export class DelayedQueueService {
  private readonly logger = new Logger(DelayedQueueService.name);
  private readonly memory = new Map<string, Map<string, number>>();
  private readonly warnFallback = createFallbackWarner(this.logger, 'the delayed queue');

  constructor(private readonly redis: RedisService) {}

  /** Add an entry that becomes due at `dueAtMs` (re-adding the same member re-schedules it). */
  async schedule(queue: string, member: string, dueAtMs: number): Promise<void> {
    if (this.redis.isConnected()) {
      try {
        if (await this.redis.zadd(KEY_PREFIX + queue, dueAtMs, member)) return;
      } catch (error) {
        this.logger.error(`Redis queue ${queue} schedule failed, using in-memory fallback`, error);
      }
    }
    this.warnFallback();
    this.memoryQueue(queue).set(member, dueAtMs);
  }

  /** Take up to `limit` due entries for processing; they stay claimed for `leaseMs`. */
  async claimDue(
    queue: string,
    limit: number,
    leaseMs: number,
    now: number = Date.now()
  ): Promise<string[]> {
    const claimed: string[] = [];
    if (!this.redis.isConnected()) this.warnFallback();
    if (this.redis.isConnected()) {
      try {
        const members = await this.redis.runScript<string[]>(
          DELAYED_QUEUE_CLAIM_SCRIPT,
          [KEY_PREFIX + queue],
          [now, limit, now + leaseMs]
        );
        if (members) claimed.push(...members.map(String));
      } catch (error) {
        this.logger.error(`Redis queue ${queue} claim failed`, error);
      }
    }
    // Entries parked in memory while Redis was down are still ours to process
    const local = this.memory.get(queue);
    if (local) {
      const dueFirst = [...local].filter(([, due]) => due <= now).sort((x, y) => x[1] - y[1]);
      for (const [member] of dueFirst) {
        if (claimed.length >= limit) break;
        local.set(member, now + leaseMs);
        claimed.push(member);
      }
    }
    return claimed;
  }

  /** Remove finished entries. */
  async ack(queue: string, members: readonly string[]): Promise<void> {
    if (members.length === 0) return;
    const local = this.memory.get(queue);
    members.forEach((member) => local?.delete(member));
    if (!this.redis.isConnected()) return;
    try {
      await this.redis.zrem(KEY_PREFIX + queue, ...members);
    } catch (error) {
      this.logger.error(
        `Redis queue ${queue} ack failed (entries reappear after the lease)`,
        error
      );
    }
  }

  private memoryQueue(queue: string): Map<string, number> {
    let entries = this.memory.get(queue);
    if (!entries) {
      entries = new Map();
      this.memory.set(queue, entries);
    }
    return entries;
  }
}
