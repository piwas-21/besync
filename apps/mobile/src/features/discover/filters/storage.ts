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
  const out: Record<string, unknown> = {
    ...orderedRange(source, ['minAge', 'maxAge'], AGE_MIN, AGE_WIRE_MAX),
    ...valueInRange(source, 'maxDistanceKm', DISTANCE_MIN, DISTANCE_MAX),
    ...cleanLists(source),
    ...orderedRange(source, ['minHeightCm', 'maxHeightCm'], HEIGHT_SERVER_MIN, HEIGHT_SERVER_MAX),
    ...(source.verifiedOnly === true ? { verifiedOnly: true } : {}),
    ...(source.runOut === true ? { runOut: true } : {}),
  };
  // Once anything is set the list is explicit (even empty): that is what makes preferences soft
  const dealbreakers = pickDealbreakers(source, out);
  const explicit = dealbreakers.length > 0 || PREF_KEYS.some((key) => isSet(out, key));
  return (explicit ? { ...out, dealbreakers } : out) as FilterOverrides;
}

/** `{ [key]: value }` when the stored value is a whole number inside the range, else nothing. */
const valueInRange = (source: Record<string, unknown>, key: string, min: number, max: number) => {
  const value = source[key];
  return inRange(value, min, max) ? { [key]: value } : {};
};

/** Both bounds of a range, each only when valid; a crossed pair (min above max) is dropped whole. */
function orderedRange(
  source: Record<string, unknown>,
  [minKey, maxKey]: readonly [string, string],
  min: number,
  max: number,
): Record<string, number> {
  const low = source[minKey];
  const high = source[maxKey];
  if (inRange(low, min, max) && inRange(high, min, max) && low > high) return {};
  return { ...valueInRange(source, minKey, min, max), ...valueInRange(source, maxKey, min, max) };
}

/** Each list with its usable values only (non-empty, short strings), deduplicated and cut to the server limit. */
function cleanLists(source: Record<string, unknown>): Record<string, string[]> {
  return Object.fromEntries(
    LIST_KEYS.flatMap((key) => {
      const list = source[key];
      if (!Array.isArray(list)) return [];
      const clean = list.filter(
        (v): v is string => typeof v === 'string' && v.length > 0 && v.length <= MAX_VALUE_LENGTH,
      );
      return clean.length > 0 ? [[key, [...new Set(clean)].slice(0, LIST_LIMITS[key])]] : [];
    }),
  );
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
