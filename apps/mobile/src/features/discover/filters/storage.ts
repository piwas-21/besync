/**
 * The person's discovery filter overrides on this device, per user id (the app's `storage`
 * wrapper). Since T-217 the filters are saved on the account; the device copy is only (1) what
 * older builds saved, which moves to the account on first load and is then cleared, and (2) the
 * fallback when saving to the account failed, which moves the next time. Best effort: a failed
 * read means "no overrides", a failed write is ignored. Nothing here is the Vault.
 */
import { storage } from '../../../utils/storage';
import {
  AGE_WIRE_MAX,
  AGE_MIN,
  DISTANCE_MAX,
  DISTANCE_MIN,
  HEIGHT_SERVER_MAX,
  HEIGHT_SERVER_MIN,
  LIST_KEYS,
  MAX_DEALBREAKERS,
  PREF_KEYS,
  type FilterOverrides,
  type PrefKey,
} from './types';

const KEY_PREFIX = 'besync.discover.filters.';
/** The server limits per list (D1); longer lists would be answered with a 400. */
export const LIST_LIMITS = {
  intentions: 6,
  languages: 5,
  familyPlans: 4,
  smoking: 4,
  interests: 8,
  lookingFor: 6,
  education: 5,
  exercise: 4,
  drinking: 5,
  kids: 2,
  starSign: 12,
  cannabis: 4,
} as const;
const MAX_VALUE_LENGTH = 40;

export const filtersKeyFor = (userId: string): string => `${KEY_PREFIX}${userId}`;

const inRange = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;

/** Keeps only well-formed values: a stale or hand-edited entry never reaches the server. */
export function sanitizeOverrides(raw: unknown): FilterOverrides {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const source = raw as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  if (inRange(source.minAge, AGE_MIN, AGE_WIRE_MAX)) out.minAge = source.minAge;
  if (inRange(source.maxAge, AGE_MIN, AGE_WIRE_MAX)) out.maxAge = source.maxAge;
  if (inRange(source.maxDistanceKm, DISTANCE_MIN, DISTANCE_MAX)) out.maxDistanceKm = source.maxDistanceKm;
  for (const key of LIST_KEYS) {
    const list = source[key];
    if (!Array.isArray(list)) continue;
    const clean = list.filter(
      (v): v is string => typeof v === 'string' && v.length > 0 && v.length <= MAX_VALUE_LENGTH,
    );
    if (clean.length > 0) out[key] = [...new Set(clean)].slice(0, LIST_LIMITS[key]);
  }
  if (inRange(source.minHeightCm, HEIGHT_SERVER_MIN, HEIGHT_SERVER_MAX)) out.minHeightCm = source.minHeightCm;
  if (inRange(source.maxHeightCm, HEIGHT_SERVER_MIN, HEIGHT_SERVER_MAX)) out.maxHeightCm = source.maxHeightCm;
  if (typeof out.minHeightCm === 'number' && typeof out.maxHeightCm === 'number' && out.minHeightCm > out.maxHeightCm) {
    delete out.minHeightCm;
    delete out.maxHeightCm;
  }
  if (source.verifiedOnly === true) out.verifiedOnly = true;
  if (source.runOut === true) out.runOut = true;
  if (typeof out.minAge === 'number' && typeof out.maxAge === 'number' && out.minAge > out.maxAge) {
    delete out.minAge;
    delete out.maxAge;
  }
  // Once anything is set the list is explicit (even empty): that is what makes preferences soft
  const dealbreakers = pickDealbreakers(source, out);
  if (dealbreakers.length > 0 || PREF_KEYS.some((key) => isSet(out, key))) out.dealbreakers = dealbreakers;
  return out as FilterOverrides;
}

const isSet = (out: Record<string, unknown>, key: PrefKey): boolean => {
  if (key === 'height') return out.minHeightCm !== undefined || out.maxHeightCm !== undefined;
  if (key === 'verified') return out.verifiedOnly === true;
  return Array.isArray(out[key]) && (out[key] as unknown[]).length > 0;
};

/**
 * The dealbreakers of a stored entry: its own list when it has one. Older builds had "flexible"
 * (soft) keys and everything else strict; the first three strict preferences become dealbreakers
 * (the rest turn soft), so a migrated filter never hides more people than it did.
 */
function pickDealbreakers(source: Record<string, unknown>, out: Record<string, unknown>): PrefKey[] {
  const own = Array.isArray(source.dealbreakers) ? (source.dealbreakers as unknown[]) : null;
  const soft = Array.isArray(source.flexible) ? (source.flexible as unknown[]) : [];
  return PREF_KEYS.filter((key) => isSet(out, key) && (own ? own.includes(key) : !soft.includes(key))).slice(
    0,
    MAX_DEALBREAKERS,
  );
}

export async function loadFilterOverrides(userId: string): Promise<FilterOverrides> {
  try {
    const raw = await storage.getItem(filtersKeyFor(userId));
    return raw ? sanitizeOverrides(JSON.parse(raw)) : {};
  } catch {
    return {};
  }
}

export async function saveFilterOverrides(userId: string, overrides: FilterOverrides): Promise<void> {
  try {
    if (Object.keys(overrides).length === 0) await storage.deleteItem(filtersKeyFor(userId));
    else await storage.setItem(filtersKeyFor(userId), JSON.stringify(overrides));
  } catch {
    // Best effort: the filters still apply for this session.
  }
}

export async function clearFilterOverrides(userId: string): Promise<void> {
  try {
    await storage.deleteItem(filtersKeyFor(userId));
  } catch {
    // Best effort.
  }
}

const PENDING_PREFIX = 'besync.discover.filters.pending.';

/**
 * A change (or a Reset) the account has not confirmed yet. `base` is the account's own `updatedAt`
 * stamp the change was made on top of (null: nothing was saved; undefined: not known, the account
 * could not be read). The device clock is never compared with the account's: the change is pushed
 * only while the account still carries that stamp, so nobody changed it from another phone since.
 * `seq` orders the device copies (each new change gets the next number).
 */
export interface PendingSync {
  seq: number;
  /** The change is a Reset: the account's copy must be deleted, not replaced. */
  reset: boolean;
  base?: string | null;
}

const pendingKeyFor = (userId: string): string => `${PENDING_PREFIX}${userId}`;

const writePending = async (userId: string, entry: PendingSync): Promise<void> => {
  try {
    await storage.setItem(pendingKeyFor(userId), JSON.stringify(entry));
  } catch {
    // Best effort.
  }
};

/** Marks a new change pending, on top of the account stamp it started from (undefined: unknown). */
export async function markFilterSyncPending(
  userId: string,
  reset: boolean,
  base?: string | null,
): Promise<void> {
  const previous = await loadPendingSync(userId);
  await writePending(userId, { seq: (previous?.seq ?? 0) + 1, reset, base });
}

/** An earlier save was confirmed while a newer change waits: the newer one now builds on that stamp. */
export async function rebasePendingSync(userId: string, base: string | null): Promise<void> {
  const current = await loadPendingSync(userId);
  if (current) await writePending(userId, { ...current, base });
}

export async function loadPendingSync(userId: string): Promise<PendingSync | null> {
  try {
    const raw = await storage.getItem(pendingKeyFor(userId));
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== 'object') return null;
    const { seq, reset, base } = parsed as Record<string, unknown>;
    if (typeof seq !== 'number' || !Number.isFinite(seq)) return null;
    const stamp = typeof base === 'string' || base === null ? base : undefined;
    return { seq, reset: reset === true, ...(stamp !== undefined ? { base: stamp } : {}) };
  } catch {
    return null;
  }
}

export async function clearPendingSync(userId: string): Promise<void> {
  try {
    await storage.deleteItem(pendingKeyFor(userId));
  } catch {
    // Best effort.
  }
}
