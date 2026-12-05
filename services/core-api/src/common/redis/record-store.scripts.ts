/**
 * Types, Lua scripts and reply parsers of the record store (see RecordStoreService).
 *
 * @module Common/Redis
 */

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
  /** Field holding an epoch-ms deadline; once the Redis clock passes it the outcome is `expired`. */
  expiryField?: string;
  /** Delete the record when the cap is hit. */
  deleteWhenFull?: boolean;
}

export type ReserveResult = { outcome: 'ok'; record: RecordFields } | { outcome: FailedOutcome };

const CODE_OK = 1;
type FailedOutcome = 'missing' | 'mismatch' | 'disallowed' | 'full' | 'expired';
const CODE_BY_OUTCOME: Readonly<Record<number, FailedOutcome>> = {
  0: 'missing',
  [-1]: 'mismatch',
  [-2]: 'disallowed',
  [-3]: 'full',
  [-4]: 'expired',
};
/**
 * KEYS[1] record. ARGV: counter field, max, delete-when-full ('1'/'0'), expiry field ('' = none;
 * a field holding an epoch-ms deadline, compared with the Redis clock), allowed field ('' = none),
 * number of allowed values, the allowed values, then field/value pairs that must match.
 * Returns {code} or {1, field1, value1, ...} (the record after the increment).
 */
export const RECORD_RESERVE_SCRIPT = `
if redis.replicate_commands then
  redis.replicate_commands()
end
local counter = ARGV[1]
local max = tonumber(ARGV[2])
local deleteWhenFull = ARGV[3] == '1'
local expiryField = ARGV[4]
local allowedField = ARGV[5]
local nAllowed = tonumber(ARGV[6])
if redis.call('EXISTS', KEYS[1]) == 0 then
  return {0}
end
local idx = 7 + nAllowed
while idx < #ARGV do
  if redis.call('HGET', KEYS[1], ARGV[idx]) ~= ARGV[idx + 1] then
    return {-1}
  end
  idx = idx + 2
end
if expiryField ~= '' then
  local deadline = tonumber(redis.call('HGET', KEYS[1], expiryField))
  if deadline ~= nil then
    local time = redis.call('TIME')
    -- 1000.0: float arithmetic (an integer product would overflow 32-bit Lua integers in some VMs)
    if tonumber(time[1]) * 1000.0 + math.floor(tonumber(time[2]) / 1000) > deadline then
      return {-4}
    end
  end
end
if allowedField ~= '' then
  local current = redis.call('HGET', KEYS[1], allowedField)
  local found = false
  for i = 7, 6 + nAllowed do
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

/**
 * Read and delete a record in one step: the first caller gets the fields, every later one an
 * empty reply. Returns the flat field/value list (empty when the record is missing).
 */
export const RECORD_CONSUME_SCRIPT = `
local fields = redis.call('HGETALL', KEYS[1])
if #fields > 0 then
  redis.call('DEL', KEYS[1])
end
return fields
`;

/** Flat field/value reply of HGETALL -> record; null for an empty reply. */
export function parseFields(reply: ReadonlyArray<number | string>): RecordFields | null {
  if (reply.length === 0) return null;
  const record: RecordFields = {};
  for (let i = 0; i + 1 < reply.length; i += 2) {
    record[String(reply[i])] = String(reply[i + 1]);
  }
  return record;
}

/** Reply of RECORD_RESERVE_SCRIPT -> outcome (and the record after the increment). */
export function parseReserve(reply: Array<number | string>): ReserveResult {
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
