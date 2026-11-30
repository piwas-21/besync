/**
 * The person's own discovery filter overrides, kept on this device per user id (the app's `storage`
 * wrapper). Best effort: a failed read means "no overrides", a failed write is ignored. Nothing
 * here is the Vault: only values the person set in the filter sheet.
 */
import { storage } from '../../../utils/storage';
import { AGE_MAX, AGE_MIN, DISTANCE_MAX, DISTANCE_MIN, LIST_KEYS, type FilterOverrides } from './types';

const KEY_PREFIX = 'besync.discover.filters.';
/** The server limits per list (D1); longer lists would be answered with a 400. */
export const LIST_LIMITS = { intentions: 6, languages: 5, familyPlans: 4, smoking: 4 } as const;
const MAX_VALUE_LENGTH = 40;

export const filtersKeyFor = (userId: string): string => `${KEY_PREFIX}${userId}`;

const inRange = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;

/** Keeps only well-formed values: a stale or hand-edited entry never reaches the server. */
export function sanitizeOverrides(raw: unknown): FilterOverrides {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const source = raw as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  if (inRange(source.minAge, AGE_MIN, AGE_MAX)) out.minAge = source.minAge;
  if (inRange(source.maxAge, AGE_MIN, AGE_MAX)) out.maxAge = source.maxAge;
  if (inRange(source.maxDistanceKm, DISTANCE_MIN, DISTANCE_MAX)) out.maxDistanceKm = source.maxDistanceKm;
  for (const key of LIST_KEYS) {
    const list = source[key];
    if (!Array.isArray(list)) continue;
    const clean = list.filter(
      (v): v is string => typeof v === 'string' && v.length > 0 && v.length <= MAX_VALUE_LENGTH,
    );
    if (clean.length > 0) out[key] = [...new Set(clean)].slice(0, LIST_LIMITS[key]);
  }
  if (typeof out.minAge === 'number' && typeof out.maxAge === 'number' && out.minAge > out.maxAge) {
    delete out.minAge;
    delete out.maxAge;
  }
  return out as FilterOverrides;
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
