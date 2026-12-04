/**
 * Discover filters (T-118, T-208, T-219): the exact in-memory checks on a candidate.
 *
 * - Strict filters exclude (`matchesPublicFilters`): age as shown on the card, the public snapped
 *   distance and the verified badge.
 * - Flexible filters only rank (`flexibleMisses`).
 * - T-219: a key in the candidate's `hiddenFields`, or a PREFER_NOT_TO_SAY value, is UNSET. A hidden
 *   field is never matched, whatever its value.
 *
 * @module Connection/Discovery
 */

import {
  MAX_PUBLIC_DISTANCE_KM,
  publicDistanceKm,
  type GeoPoint,
} from '../../../common/geo/distance';
import type { FlexibleKey } from '../dto/discovery-filters.dto';
import { isPhotoVerified, pickLeadPhoto } from '../../identity/services/photo-verification';
import { calculateAge } from './discovery-profile';
import { LIST_COLUMNS, isDistanceApplied, isFlexible } from './discovery-filter-basics';
import type { FeedFilters, ListKey } from './discovery-filter-types';

/** The stored value that means "no answer" (never matched, like null). */
const PREFER_NOT_TO_SAY = 'PREFER_NOT_TO_SAY';

export interface FilterCandidate extends GeoPoint {
  dateOfBirth: Date;
  heightCm?: number | null;
  /** Detail keys the candidate hides from other people (T-219). */
  hiddenFields?: readonly string[] | null;
  photos?: readonly { id: string; isPrimary: boolean; order: number; createdAt: Date }[];
  user?: {
    photoVerified?: boolean | null;
    photoVerifiedPhotoId?: string | null;
    soulIdVerified?: boolean | null;
  } | null;
  [column: string]: unknown;
}

const ageMatches = (c: FilterCandidate, f: FeedFilters) => {
  const age = calculateAge(c.dateOfBirth);
  return (f.minAge === undefined || age >= f.minAge) && (f.maxAge === undefined || age <= f.maxAge);
};

const distanceMatches = (c: FilterCandidate, f: FeedFilters, v: GeoPoint | null | undefined) => {
  const km = publicDistanceKm(v, c);
  return km !== undefined && km <= (f.maxDistanceKm ?? MAX_PUBLIC_DISTANCE_KM);
};

const isHidden = (c: FilterCandidate, key: string) => c.hiddenFields?.includes(key) === true;

const heightMatches = (c: FilterCandidate, f: FeedFilters) => {
  const h = c.heightCm;
  if (typeof h !== 'number' || isHidden(c, 'heightCm')) return false;
  return (
    (f.minHeightCm === undefined || h >= f.minHeightCm) &&
    (f.maxHeightCm === undefined || h <= f.maxHeightCm)
  );
};

function listMatches(c: FilterCandidate, f: FeedFilters, key: ListKey): boolean {
  const wanted = f[key];
  if (!wanted) return true;
  const { column, array } = LIST_COLUMNS[key];
  const value = c[column];
  // Unset: no value, a hidden key, or "prefer not to say".
  if (value === null || value === undefined || value === PREFER_NOT_TO_SAY || isHidden(c, column)) {
    return false;
  }
  return array
    ? Array.isArray(value) && value.some((v) => wanted.includes(v as string))
    : wanted.includes(value as string);
}

export function isVerified(c: FilterCandidate): boolean {
  const user = c.user ?? {};
  return isPhotoVerified(user, pickLeadPhoto(c.photos ?? [])?.id) || user.soulIdVerified === true;
}

/**
 * The exact checks the database cannot do, for strict filters: age as shown on the card, the
 * public snapped distance and the verified badge. A candidate without a position never passes an
 * applied distance filter. Flexible filters never exclude here (see {@link flexibleMisses}).
 */
export function matchesPublicFilters(
  candidate: FilterCandidate,
  filters: FeedFilters,
  viewerPosition: GeoPoint | null | undefined
): boolean {
  const hasAge = filters.minAge !== undefined || filters.maxAge !== undefined;
  if (hasAge && !isFlexible(filters, 'age') && !ageMatches(candidate, filters)) return false;
  if (
    isDistanceApplied(filters) &&
    !isFlexible(filters, 'distance') &&
    !distanceMatches(candidate, filters, viewerPosition)
  ) {
    return false;
  }
  if (filters.verifiedOnly && !isFlexible(filters, 'verified') && !isVerified(candidate)) {
    return false;
  }
  return true;
}

function flexibleKeyMatches(
  candidate: FilterCandidate,
  filters: FeedFilters,
  viewerPosition: GeoPoint | null | undefined,
  key: FlexibleKey
): boolean {
  if (key === 'age') return ageMatches(candidate, filters);
  if (key === 'distance') return distanceMatches(candidate, filters, viewerPosition);
  if (key === 'height') return heightMatches(candidate, filters);
  if (key === 'verified') return isVerified(candidate);
  return listMatches(candidate, filters, key);
}

/**
 * How many flexible filters the candidate misses (0 = a full match). The page is ordered by
 * this (stable), so matches come first and the others follow.
 */
export function flexibleMisses(
  candidate: FilterCandidate,
  filters: FeedFilters,
  viewerPosition: GeoPoint | null | undefined
): number {
  let misses = 0;
  for (const key of filters.flexible ?? []) {
    if (!flexibleKeyMatches(candidate, filters, viewerPosition, key)) misses++;
  }
  return misses;
}
