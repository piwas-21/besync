/**
 * Small predicates and tables shared by the Discover filter modules (T-118, T-208): where each
 * list filter lives on the profile, and whether a key or the distance filter is on.
 *
 * @module Connection/Discovery
 */

import type { GeoPoint } from '../../../common/geo/distance';
import { FILTER_ANY, FILTER_MAX_DISTANCE_KM, type FlexibleKey } from '../dto/discovery-filters.dto';
import type { FeedFilters, ListKey } from './discovery-filter-types';

/** Where each list filter lives on the profile; `array` columns match when one value is shared. */
export const LIST_COLUMNS: Record<ListKey, { column: string; array: boolean }> = {
  intentions: { column: 'datingMode', array: false },
  languages: { column: 'languages', array: true },
  familyPlans: { column: 'kidsWants', array: false },
  smoking: { column: 'smoking', array: false },
  interests: { column: 'interests', array: true },
  education: { column: 'educationLevel', array: false },
  exercise: { column: 'exercise', array: false },
  drinking: { column: 'drinking', array: false },
  kids: { column: 'kidsHas', array: false },
  lookingFor: { column: 'lookingFor', array: true },
  starSign: { column: 'starSign', array: false },
  cannabis: { column: 'cannabis', array: false },
};
export const LIST_KEYS = Object.keys(LIST_COLUMNS) as ListKey[];

export const isListFilter = (v: string[] | undefined): v is string[] =>
  Array.isArray(v) && !(v.length === 1 && v[0] === FILTER_ANY);

const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export const hasValidPosition = (
  p: GeoPoint | null | undefined
): p is { latitude: number; longitude: number } =>
  !!p &&
  isFiniteNumber(p.latitude) &&
  isFiniteNumber(p.longitude) &&
  Math.abs(p.latitude) <= 90 &&
  Math.abs(p.longitude) <= 180;

/** A real limit was requested (100 = no limit). */
export const isDistanceFilterOn = (f: FeedFilters) =>
  f.maxDistanceKm !== undefined && f.maxDistanceKm < FILTER_MAX_DISTANCE_KM;

export const isDistanceApplied = (f: FeedFilters) =>
  isDistanceFilterOn(f) && !f.distanceUnavailable;

export const isFlexible = (f: FeedFilters, key: FlexibleKey) => f.flexible?.includes(key) === true;

/** Does the resolved filter set have a real value for this key? */
export function isKeyActive(f: FeedFilters, key: FlexibleKey): boolean {
  if (key === 'age') return f.minAge !== undefined || f.maxAge !== undefined;
  if (key === 'distance') return isDistanceApplied(f);
  if (key === 'height') return f.minHeightCm !== undefined || f.maxHeightCm !== undefined;
  if (key === 'verified') return f.verifiedOnly === true;
  return f[key] !== undefined;
}
