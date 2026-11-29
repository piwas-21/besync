/**
 * Availability date cap (T-074)
 *
 * Limits how many distinct evenings one user may submit per conversation per Amsterdam day, so
 * the overlap cannot be used to read the other person's whole set of evenings in one day (the
 * change limit alone allows 3 x 7 probes against a 15-day window).
 *
 * The check and the write are one atomic step: a Lua script on Redis (shared between instances),
 * or a synchronous check-and-add in process when Redis is unset or unreachable. A request that
 * would push the day's union over the cap adds nothing.
 *
 * @module Communication/DatePlanner
 */

import { Injectable, Logger } from '@nestjs/common';
import { RedisService } from '../../../common/redis/redis.service';
import { createFallbackWarner } from '../../../common/redis/fallback-warning';

/** Distinct dates per user, per conversation, per Amsterdam day. */
export const AVAILABILITY_DISTINCT_DATES_PER_DAY = 10;

const KEY_PREFIX = 'date-avail-dates:';
/** Longer than any Amsterdam day (25 h on the DST change); the key also names the day. */
const TTL_SECONDS = 2 * 24 * 60 * 60;
const SWEEP_EVERY = 500;

/**
 * KEYS[1] set of counted dates; ARGV: limit, ttl seconds, then the requested dates.
 * Returns {0, count} when the union would exceed the limit (nothing added), otherwise
 * {1, ...added dates}.
 */
export const DATE_CAP_RESERVE_SCRIPT = `
local limit = tonumber(ARGV[1])
local fresh = {}
for i = 3, #ARGV do
  if redis.call('SISMEMBER', KEYS[1], ARGV[i]) == 0 then
    fresh[#fresh + 1] = ARGV[i]
  end
end
local count = redis.call('SCARD', KEYS[1])
if count + #fresh > limit then
  return {0, count}
end
if #fresh > 0 then
  redis.call('SADD', KEYS[1], unpack(fresh))
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[2]))
end
return {1, unpack(fresh)}
`;

export interface DateCapReservation {
  allowed: boolean;
  /** The dates this request added to the day's count (for release on a failed write). */
  added: readonly string[];
  /** Which store counted them: a release only goes back to that store. */
  store: 'redis' | 'memory';
}

@Injectable()
export class AvailabilityDateCap {
  private readonly logger = new Logger(AvailabilityDateCap.name);
  private readonly memory = new Map<string, { dates: ReadonlySet<string>; expiresAt: number }>();
  private calls = 0;
  private readonly warnFallback = createFallbackWarner(this.logger, 'availability date cap');

  constructor(private readonly redis: RedisService) {}

  /** Count `dates` toward the day's union unless that would exceed the cap. Atomic. */
  async reserve(
    key: string,
    dates: readonly string[],
    limit: number = AVAILABILITY_DISTINCT_DATES_PER_DAY
  ): Promise<DateCapReservation> {
    if (this.redis.isConnected()) {
      try {
        const reply = await this.redis.runScript<Array<string | number>>(
          DATE_CAP_RESERVE_SCRIPT,
          [KEY_PREFIX + key],
          [limit, TTL_SECONDS, ...dates]
        );
        if (reply) {
          const [flag, ...rest] = reply;
          return Number(flag) === 1
            ? { allowed: true, added: rest.map(String), store: 'redis' }
            : { allowed: false, added: [], store: 'redis' };
        }
      } catch (error) {
        this.logger.error('Redis date cap failed, using in-memory fallback', error);
      }
    }
    this.warnFallback();
    return this.reserveInMemory(key, dates, limit);
  }

  /** Take back the dates a request added (its write failed). Never throws. */
  async release(
    key: string,
    reservation: Pick<DateCapReservation, 'added' | 'store'>
  ): Promise<void> {
    const { added, store } = reservation;
    if (added.length === 0) return;
    if (store === 'memory') {
      const current = this.memory.get(key);
      if (current) {
        const dates = new Set([...current.dates].filter((d) => !added.includes(d)));
        this.memory.set(key, { dates, expiresAt: current.expiresAt });
      }
      return;
    }
    if (!this.redis.isConnected()) return;
    try {
      await this.redis.getClient().srem(KEY_PREFIX + key, ...added);
    } catch (error) {
      this.logger.error('Redis date cap release failed', error);
    }
  }

  private reserveInMemory(
    key: string,
    dates: readonly string[],
    limit: number
  ): DateCapReservation {
    const now = Date.now();
    this.sweep(now);
    const entry = this.memory.get(key);
    const live = entry && entry.expiresAt > now ? entry.dates : new Set<string>();
    const added = dates.filter((d) => !live.has(d));
    if (live.size + added.length > limit) return { allowed: false, added: [], store: 'memory' };
    this.memory.set(key, {
      dates: new Set([...live, ...added]),
      expiresAt: now + TTL_SECONDS * 1000,
    });
    return { allowed: true, added, store: 'memory' };
  }

  private sweep(now: number): void {
    this.calls += 1;
    if (this.calls % SWEEP_EVERY !== 0) return;
    for (const [key, entry] of this.memory) {
      if (entry.expiresAt <= now) this.memory.delete(key);
    }
  }
}
