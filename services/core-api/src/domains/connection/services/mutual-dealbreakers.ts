/**
 * Mutual dealbreakers (T-217).
 *
 * A dealbreaker is mutual: a profile is shown only if it meets MY dealbreakers (the strict filters
 * of the feed) AND I meet THEIRS. Their dealbreakers are stored server-side
 * (`DiscoveryFilterSettings`), so the feed can check them for both people.
 *
 * Same rule as Hinge: if I left the field empty, answered "Prefer not to say" or hid the field
 * (T-219 `hiddenFields`), their dealbreaker on that field excludes me: a hidden value is unset. Only preferences can be dealbreakers; age and distance are not mutual.
 *
 * @module Connection/Discovery
 */

import { PREFER_NOT_TO_SAY } from '../../identity/constants/profile-options';
import {
  DEALBREAKER_KEYS,
  FILTER_ANY,
  MAX_DEALBREAKERS,
  type DealbreakerKey,
} from '../dto/discovery-filters.dto';
import { LIST_COLUMNS, isVerified, type FilterCandidate } from './discovery-filters';
import { isFieldAnswered } from './viewer-answers';
import { isPremiumKey } from '../config/filter-tiers';

/** A stored settings row, as the feed reads it from another person's account. */
export interface StoredFilterSettings {
  filters?: unknown;
  dealbreakers?: readonly string[] | null;
}

const isStringList = (v: unknown): v is string[] =>
  Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'string');

/** The stored value of a list filter, or undefined when it is off (absent, empty or `ANY`). */
function storedList(filters: Record<string, unknown>, key: string): string[] | undefined {
  const v = filters[key];
  if (!isStringList(v)) return undefined;
  return v.length === 1 && v[0] === FILTER_ANY ? undefined : v;
}

/** The dealbreaker keys of a stored row: known keys only, at most {@link MAX_DEALBREAKERS}. */
export function storedDealbreakers(
  settings: StoredFilterSettings | null | undefined
): DealbreakerKey[] {
  const raw = settings?.dealbreakers;
  if (!Array.isArray(raw)) return [];
  const known = new Set<string>(DEALBREAKER_KEYS);
  const keys = raw.filter((k): k is DealbreakerKey => known.has(k));
  return Array.from(new Set(keys)).slice(0, MAX_DEALBREAKERS);
}

/** The viewer hides this detail from other people (T-219): it counts as unset. */
const isHidden = (viewer: FilterCandidate, key: string): boolean =>
  viewer.hiddenFields?.includes(key) === true;

function meetsHeight(viewer: FilterCandidate, filters: Record<string, unknown>): boolean {
  const min = typeof filters.minHeightCm === 'number' ? filters.minHeightCm : undefined;
  const max = typeof filters.maxHeightCm === 'number' ? filters.maxHeightCm : undefined;
  if (min === undefined && max === undefined) return true;
  const h = viewer.heightCm;
  if (typeof h !== 'number' || isHidden(viewer, 'heightCm')) return false;
  return (min === undefined || h >= min) && (max === undefined || h <= max);
}

function meetsList(
  viewer: FilterCandidate,
  wanted: string[],
  key: keyof typeof LIST_COLUMNS
): boolean {
  const { column, array } = LIST_COLUMNS[key];
  const value = viewer[column];
  if (value === null || value === undefined || isHidden(viewer, column)) return false;
  if (array) {
    return (
      Array.isArray(value) &&
      value.some(
        (v: unknown) => typeof v === 'string' && v !== PREFER_NOT_TO_SAY && wanted.includes(v)
      )
    );
  }
  return value !== PREFER_NOT_TO_SAY && wanted.includes(value as string);
}

/** One dealbreaker against the viewer's answers; a filter that is off passes. */
function meetsDealbreaker(
  viewer: FilterCandidate,
  key: ReturnType<typeof storedDealbreakers>[number],
  filters: Record<string, unknown>
): boolean {
  if (key === 'height') return meetsHeight(viewer, filters);
  if (key === 'verified') return filters.verifiedOnly !== true || isVerified(viewer);
  const wanted = storedList(filters, key);
  return !wanted || meetsList(viewer, wanted, key);
}

/**
 * Does `viewer` meet the dealbreakers stored by the other person? No row, no dealbreakers or a
 * dealbreaker whose filter is off all pass. A dealbreaker its owner no longer stands behind (they
 * left the field empty or hid it) is ignored. `viewer` is the viewer's own profile row (with photos
 * and user for the verified check); `owner` is the other person's row. A dealbreaker on a Premium
 * key (T-228) only counts while its owner has Premium (`ownerPremium`).
 */
export function meetsTheirDealbreakers(
  viewer: FilterCandidate,
  theirs: StoredFilterSettings | null | undefined,
  owner: FilterCandidate | null | undefined,
  { ownerPremium }: { ownerPremium: boolean }
): boolean {
  const keys = storedDealbreakers(theirs);
  if (keys.length === 0) return true;
  const filters =
    theirs?.filters && typeof theirs.filters === 'object'
      ? (theirs.filters as Record<string, unknown>)
      : {};
  return keys.every((key) => {
    if (!ownerPremium && isPremiumKey(key)) return true;
    if (owner && !isFieldAnswered(owner, key)) return true;
    return meetsDealbreaker(viewer, key, filters);
  });
}
