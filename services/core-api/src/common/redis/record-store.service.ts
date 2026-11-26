/**
 * Record Store Service
 *
 * Short-lived records (a hash of string fields with a TTL) that must be visible to every
 * instance: pending phone OTP bindings, selfie verification requests. The one operation that has
 * to be atomic across instances is {@link RecordStoreService.reserve}: check the record exists,
 * belongs to the caller, is in an allowed state and has not used up its counter, then increment
 * the counter, all in one Lua script. Parallel guesses on any number of instances therefore
 * share one cap.
 *
 * Without Redis (not configured, or unreachable) an in-process map with the same semantics takes
 * over, so a single instance behaves exactly as before.
 *
 * @module Common/Redis
 */

import { Injectable, Logger } from '@nestjs/common';
import { RedisService } from './redis.service';

export type RecordFields = Record<string, string>;

export interface ReserveSpec {
  /** Numeric field to increment. */
  counterField: string;
  /** The reservation fails with `full` once the counter has reached this value. */
  max: number;
  /** Fields that must equal these values (`mismatch` otherwise), e.g. the owning user. */
  match?: Readonly<Record<string, string>>;
  /** `field` must hold one of `values` (`disallowed` otherwise), e.g. a still-open status. */
  allowed?: { field: string; values: readonly string[] };
  /** Delete the record when the cap is hit. */
  deleteWhenFull?: boolean;
}

export type ReserveResult =
  | { outcome: 'ok'; record: RecordFields }
  | { outcome: 'missing' | 'mismatch' | 'disallowed' | 'full' };

const CODE_OK = 1;
const CODE_BY_OUTCOME: Readonly<Record<number, 'missing' | 'mismatch' | 'disallowed' | 'full'>> = {
  0: 'missing',
  [-1]: 'mismatch',
  [-2]: 'disallowed',
  [-3]: 'full',
};

/**
 * KEYS[1] record. ARGV: counter field, max, delete-when-full ('1'/'0'), allowed field ('' = none),
 * number of allowed values, the allowed values, then field/value pairs that must match.
 * Returns {code} or {1, field1, value1, ...} (the record after the increment).
 */
export const RECORD_RESERVE_SCRIPT = `
local counter = ARGV[1]
local max = tonumber(ARGV[2])
local deleteWhenFull = ARGV[3] == '1'
local allowedField = ARGV[4]
local nAllowed = tonumber(ARGV[5])
if redis.call('EXISTS', KEYS[1]) == 0 then
  return {0}
end
local idx = 6 + nAllowed
while idx < #ARGV do
  if redis.call('HGET', KEYS[1], ARGV[idx]) ~= ARGV[idx + 1] then
    return {-1}
  end
  idx = idx + 2
end
if allowedField ~= '' then
  local current = redis.call('HGET', KEYS[1], allowedField)
  local found = false
  for i = 6, 5 + nAllowed do
    if ARGV[i] == current then
      found = true
    end
  end
  if not found then
    return {-2}
  end
end
local used = tonumber(redis.call('HGET', KEYS[1], counter)) or 0
if used >= max then
  if deleteWhenFull then
    redis.call('DEL', KEYS[1])
  end
  return {-3}
end
redis.call('HINCRBY', KEYS[1], counter, 1)
local out = redis.call('HGETALL', KEYS[1])
table.insert(out, 1, 1)
return out
`;

/** Set one field, only while the record still exists (never resurrects an expired record). */
export const RECORD_SET_IF_EXISTS_SCRIPT = `
if redis.call('EXISTS', KEYS[1]) == 0 then
  return 0
end
redis.call('HSET', KEYS[1], ARGV[1], ARGV[2])
return 1
`;

/** Add `delta` to a numeric field (floor 0), only while the record still exists. */
export const RECORD_ADJUST_IF_EXISTS_SCRIPT = `
if redis.call('EXISTS', KEYS[1]) == 0 then
  return -1
end
local value = (tonumber(redis.call('HGET', KEYS[1], ARGV[1])) or 0) + tonumber(ARGV[2])
if value < 0 then
  value = 0
end
redis.call('HSET', KEYS[1], ARGV[1], string.format('%d', value))
return value
`;

interface MemoryRecord {
  fields: RecordFields;
  expiresAt: number;
}

const MEMORY_SWEEP_THRESHOLD = 1000;

@Injectable()
export class RecordStoreService {
  private readonly logger = new Logger(RecordStoreService.name);
  private readonly memory = new Map<string, MemoryRecord>();

  constructor(private readonly redis: RedisService) {}

  /** Create (or overwrite) a record that disappears after `ttlMs`. */
  async create(key: string, fields: RecordFields, ttlMs: number): Promise<void> {
    const stored = await this.tryRedis('create', () => this.redis.hsetWithTtl(key, fields, ttlMs));
    if (stored?.value) return;
    this.sweep();
    this.memory.set(key, { fields: { ...fields }, expiresAt: Date.now() + ttlMs });
  }

  /** The record, or null when it does not exist (or has expired). */
  async get(key: string): Promise<RecordFields | null> {
    const stored = await this.tryRedis('read', () => this.redis.hgetall(key));
    if (stored) return stored.value;
    const record = this.live(key);
    return record ? { ...record.fields } : null;
  }

  async delete(key: string): Promise<void> {
    this.memory.delete(key);
    await this.tryRedis('delete', () => this.redis.del(key));
  }

  /** Overwrite one field of an existing record; false when the record is gone. */
  async setField(key: string, field: string, value: string): Promise<boolean> {
    const stored = await this.tryRedis('update', () =>
      this.redis.runScript<number>(RECORD_SET_IF_EXISTS_SCRIPT, [key], [field, value])
    );
    if (stored && stored.value !== null) return Number(stored.value) === 1;
    const record = this.live(key);
    if (!record) return false;
    record.fields = { ...record.fields, [field]: value };
    return true;
  }

  /** Add `delta` to a numeric field of an existing record (never below 0). */
  async adjust(key: string, field: string, delta: number): Promise<void> {
    const stored = await this.tryRedis('adjust', () =>
      this.redis.runScript<number>(RECORD_ADJUST_IF_EXISTS_SCRIPT, [key], [field, delta])
    );
    if (stored && stored.value !== null) return;
    const record = this.live(key);
    if (!record) return;
    const next = Math.max(0, (Number(record.fields[field]) || 0) + delta);
    record.fields = { ...record.fields, [field]: String(next) };
  }

  /** Atomically check the preconditions and take one unit of the record's counter. */
  async reserve(key: string, spec: ReserveSpec): Promise<ReserveResult> {
    const allowed = spec.allowed?.values ?? [];
    const args: Array<string | number> = [
      spec.counterField,
      spec.max,
      spec.deleteWhenFull ? '1' : '0',
      spec.allowed?.field ?? '',
      allowed.length,
      ...allowed,
      ...Object.entries(spec.match ?? {}).flat(),
    ];
    const stored = await this.tryRedis('reserve', () =>
      this.redis.runScript<Array<number | string>>(RECORD_RESERVE_SCRIPT, [key], args)
    );
    if (stored && stored.value !== null) return this.parseReserve(stored.value);
    return this.reserveInMemory(key, spec);
  }

  // ------------------------------------------------------------------

  /**
   * Run a Redis operation. Resolves undefined when Redis is not connected or the call failed,
   * so the caller falls through to the in-memory path.
   */
  private async tryRedis<T>(
    what: string,
    operation: () => Promise<T>
  ): Promise<{ value: T } | undefined> {
    if (!this.redis.isConnected()) return undefined;
    try {
      return { value: await operation() };
    } catch (error) {
      this.logger.error(`Redis record ${what} failed, using in-memory fallback`, error);
      return undefined;
    }
  }

  private parseReserve(reply: Array<number | string>): ReserveResult {
    const code = Number(reply[0]);
    if (code !== CODE_OK) {
      return { outcome: CODE_BY_OUTCOME[code] ?? 'missing' };
    }
    const record: RecordFields = {};
    for (let i = 1; i + 1 < reply.length; i += 2) {
      record[String(reply[i])] = String(reply[i + 1]);
    }
    return { outcome: 'ok', record };
  }

  private reserveInMemory(key: string, spec: ReserveSpec): ReserveResult {
    const record = this.live(key);
    if (!record) return { outcome: 'missing' };
    for (const [field, value] of Object.entries(spec.match ?? {})) {
      if (record.fields[field] !== value) return { outcome: 'mismatch' };
    }
    if (spec.allowed) {
      const current = record.fields[spec.allowed.field];
      if (current === undefined || !spec.allowed.values.includes(current)) {
        return { outcome: 'disallowed' };
      }
    }
    const used = Number(record.fields[spec.counterField]) || 0;
    if (used >= spec.max) {
      if (spec.deleteWhenFull) this.memory.delete(key);
      return { outcome: 'full' };
    }
    record.fields = { ...record.fields, [spec.counterField]: String(used + 1) };
    return { outcome: 'ok', record: { ...record.fields } };
  }

  private live(key: string): MemoryRecord | undefined {
    const record = this.memory.get(key);
    if (record && record.expiresAt <= Date.now()) {
      this.memory.delete(key);
      return undefined;
    }
    return record;
  }

  private sweep(): void {
    if (this.memory.size < MEMORY_SWEEP_THRESHOLD) return;
    const now = Date.now();
    for (const [key, record] of this.memory) {
      if (record.expiresAt <= now) this.memory.delete(key);
    }
  }
}
