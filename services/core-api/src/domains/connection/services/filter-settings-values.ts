/**
 * What a saved Discover filter row holds, and how a validated body becomes one (T-217). Pure, so
 * the Vault move (T-222) can share it with the settings service without a circular import.
 *
 * @module Connection/Discovery
 */

import {
  DEALBREAKER_KEYS,
  FILTER_ANY,
  MAX_DEALBREAKERS,
  type DealbreakerKey,
  type DiscoveryFeedQuery,
} from '../dto/discovery-filters.dto';

/** The feed-query keys that are stored as filter values (not the dealbreakers or run-out flag). */
const VALUE_KEYS = [
  'minAge',
  'maxAge',
  'maxDistanceKm',
  'intentions',
  'languages',
  'familyPlans',
  'smoking',
  'interests',
  'minHeightCm',
  'maxHeightCm',
  'education',
  'exercise',
  'drinking',
  'kids',
  'lookingFor',
  'starSign',
  'cannabis',
  'verifiedOnly',
] as const satisfies readonly (keyof DiscoveryFeedQuery)[];

const isRealList = (v: unknown): boolean =>
  Array.isArray(v) && v.length > 0 && !(v.length === 1 && v[0] === FILTER_ANY);

/** Does the stored filter set hold a real value for this preference? */
export function hasValue(filters: Record<string, unknown>, key: DealbreakerKey): boolean {
  if (key === 'height') {
    return typeof filters.minHeightCm === 'number' || typeof filters.maxHeightCm === 'number';
  }
  if (key === 'verified') return filters.verifiedOnly === true;
  return isRealList(filters[key]);
}

/** Pure: the row to store for a validated body (values only, dealbreakers that have a value). */
export function toStoredSettings(body: DiscoveryFeedQuery): {
  filters: Record<string, unknown>;
  dealbreakers: DealbreakerKey[];
  runOut: boolean;
} {
  const filters: Record<string, unknown> = {};
  for (const key of VALUE_KEYS) {
    const value = body[key];
    if (value !== undefined) filters[key] = value;
  }
  const known = new Set<string>(DEALBREAKER_KEYS);
  const wanted = (body.dealbreakers ?? []).filter(
    (k): k is DealbreakerKey => known.has(k) && hasValue(filters, k as DealbreakerKey)
  );
  return {
    filters,
    dealbreakers: Array.from(new Set(wanted)).slice(0, MAX_DEALBREAKERS),
    runOut: body.runOut === true,
  };
}
