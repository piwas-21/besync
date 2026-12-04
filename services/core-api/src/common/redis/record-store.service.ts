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
import { createFallbackWarner } from './fallback-warning';
import {
  RECORD_ADJUST_IF_EXISTS_SCRIPT,
  RECORD_CONSUME_SCRIPT,
  RECORD_RESERVE_SCRIPT,
  RECORD_SET_IF_EXISTS_SCRIPT,
  parseFields,
  parseReserve,
  type RecordFields,
  type ReserveResult,
  type ReserveSpec,
} from './record-store.scripts';
import { RedisService } from './redis.service';

export {
  RECORD_ADJUST_IF_EXISTS_SCRIPT,
  RECORD_CONSUME_SCRIPT,
  RECORD_RESERVE_SCRIPT,
  RECORD_SET_IF_EXISTS_SCRIPT,
} from './record-store.scripts';
export type { RecordFields, ReserveResult, ReserveSpec } from './record-store.scripts';

interface MemoryRecord {
  fields: RecordFields;
  expiresAt: number;
}

const MEMORY_SWEEP_THRESHOLD = 1000;

@Injectable()
export class RecordStoreService {
  private readonly logger = new Logger(RecordStoreService.name);
  private readonly memory = new Map<string, MemoryRecord>();
  private readonly warnFallback = createFallbackWarner(this.logger, 'verification state');

  constructor(private readonly redis: RedisService) {}

  /**
   * Create (or overwrite) a record that disappears after `ttlMs`. Resolves true when it was stored
   * in Redis (visible to every instance), false when only this process holds it (fallback).
   */
  async create(key: string, fields: RecordFields, ttlMs: number): Promise<boolean> {
    const stored = await this.tryRedis('create', () => this.redis.hsetWithTtl(key, fields, ttlMs));
    if (stored?.value) return true;
    this.sweep();
    this.memory.set(key, { fields: { ...fields }, expiresAt: Date.now() + ttlMs });
    return false;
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

  /**
   * Claim `key` for `ttlMs`: true for exactly one caller (across instances), false for everyone
   * else until the claim expires. Used to burn single-use values such as ID tokens.
   */
  async claimOnce(key: string, ttlMs: number): Promise<boolean> {
    const stored = await this.tryRedis('claim', () => this.redis.setIfAbsent(key, '1', ttlMs));
    if (stored && stored.value !== null) return stored.value;
    if (this.live(key)) return false;
    this.sweep();
    this.memory.set(key, { fields: {}, expiresAt: Date.now() + ttlMs });
    return true;
  }

  /**
   * Read and delete a record in one atomic step (single-use records such as nonces): the first
   * caller gets its fields, any later or concurrent caller gets null.
   */
  async consume(key: string): Promise<RecordFields | null> {
    const stored = await this.tryRedis('consume', () =>
      this.redis.runScript<Array<number | string>>(RECORD_CONSUME_SCRIPT, [key], [])
    );
    if (stored && stored.value !== null) return parseFields(stored.value);
    const record = this.live(key);
    if (!record) return null;
    this.memory.delete(key);
    return { ...record.fields };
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
      spec.expiryField ?? '',
      spec.allowed?.field ?? '',
      allowed.length,
      ...allowed,
      ...Object.entries(spec.match ?? {}).flat(),
    ];
    const stored = await this.tryRedis('reserve', () =>
      this.redis.runScript<Array<number | string>>(RECORD_RESERVE_SCRIPT, [key], args)
    );
    if (stored && stored.value !== null) return parseReserve(stored.value);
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
    if (!this.redis.isConnected()) {
      this.warnFallback();
      return undefined;
    }
    try {
      return { value: await operation() };
    } catch (error) {
      this.logger.error(`Redis record ${what} failed, using in-memory fallback`, error);
      this.warnFallback();
      return undefined;
    }
  }

  private reserveInMemory(key: string, spec: ReserveSpec): ReserveResult {
    const record = this.live(key);
    if (!record) return { outcome: 'missing' };
    for (const [field, value] of Object.entries(spec.match ?? {})) {
      if (record.fields[field] !== value) return { outcome: 'mismatch' };
    }
    const deadline = spec.expiryField ? Number(record.fields[spec.expiryField]) : Number.NaN;
    if (!Number.isNaN(deadline) && Date.now() > deadline) return { outcome: 'expired' };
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
