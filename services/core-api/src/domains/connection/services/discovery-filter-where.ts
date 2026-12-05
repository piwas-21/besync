/**
 * Discover filters (T-118, T-208): the Prisma `where` additions for the resolved filters.
 *
 * Distance compares the public snapped `distanceKm` (D4): the DB only gets a latitude/longitude
 * bounding box with margin, the exact value is checked in memory. A flexible filter stays out of
 * the `where` (it ranks, it does not exclude).
 *
 * @module Connection/Discovery
 */

import type { GeoPoint } from '../../../common/geo/distance';
import {
  LIST_COLUMNS,
  LIST_KEYS,
  hasValidPosition,
  isDistanceApplied,
  isFlexible,
} from './discovery-filter-basics';
import type { FeedFilters, ResolvedFilters } from './discovery-filter-types';

type Clause = Record<string, unknown>;

/**
 * Extra km around the distance: public positions are snapped to 2 decimals (up to ~0.8 km
 * per point, ~1.6 km for two) and the public value is rounded to whole km (0.5): worst case
 * ~2.08 km, so 2.2 km keeps a small safety factor. No extra degree pad (it would make a
 * 1 km filter scan a ~5 km box).
 */
export const DISTANCE_BOX_MARGIN_KM = 2.2;
const EARTH_RADIUS_KM = 6371;

/** Matches only candidates who show `key` (it is not in their hiddenFields) and whose column meets `cond`. */
const whenShown = (key: string, column: Clause) => ({
  AND: [{ NOT: { hiddenFields: { has: key } } }, column],
});

function yearsAgo(now: Date, years: number, dayOffset: number): Date {
  const d = new Date(now.getFullYear() - years, now.getMonth(), now.getDate());
  d.setDate(d.getDate() + dayOffset);
  return d;
}

/**
 * Bounding box (degrees) that surely contains every position whose public distance is at most
 * `maxDistanceKm`. Longitude is left open near the poles and across the antimeridian.
 */
export function distanceBoundingBox(
  viewer: { latitude: number; longitude: number },
  maxDistanceKm: number
) {
  const radiusKm = maxDistanceKm + DISTANCE_BOX_MARGIN_KM;
  const delta = radiusKm / EARTH_RADIUS_KM;
  const dLat = (delta * 180) / Math.PI;
  const latitude = {
    gte: Math.max(-90, viewer.latitude - dLat),
    lte: Math.min(90, viewer.latitude + dLat),
  };
  const ratio = Math.sin(delta) / Math.cos((viewer.latitude * Math.PI) / 180);
  const absRatio = Math.abs(ratio);
  if (absRatio >= 1 || Number.isNaN(absRatio)) return { latitude };
  const dLng = (Math.asin(ratio) * 180) / Math.PI;
  if (viewer.longitude - dLng < -180 || viewer.longitude + dLng > 180) return { latitude };
  return {
    latitude,
    longitude: { gte: viewer.longitude - dLng, lte: viewer.longitude + dLng },
  };
}

/** Age -> dateOfBirth range, one day looser than exact; the exact age is checked in memory. */
function ageClauses(filters: FeedFilters, now: Date): Clause[] {
  if (isFlexible(filters, 'age')) return [];
  const dob: { lte?: Date; gt?: Date } = {};
  if (filters.minAge !== undefined) dob.lte = yearsAgo(now, filters.minAge, 1);
  if (filters.maxAge !== undefined) dob.gt = yearsAgo(now, filters.maxAge + 1, -1);
  return dob.lte || dob.gt ? [{ dateOfBirth: dob }] : [];
}

function listClauses(filters: FeedFilters): Clause[] {
  const clauses: Clause[] = [];
  for (const key of LIST_KEYS) {
    const values = filters[key];
    if (!values || isFlexible(filters, key)) continue;
    const { column, array } = LIST_COLUMNS[key];
    const condition = array ? { hasSome: values } : { in: values };
    // The intention (datingMode) is not a detail a person can hide.
    const shown =
      key === 'intentions' ? { [column]: condition } : whenShown(column, { [column]: condition });
    clauses.push(shown);
  }
  return clauses;
}

function heightClauses(filters: FeedFilters): Clause[] {
  if (isFlexible(filters, 'height')) return [];
  const height: { gte?: number; lte?: number } = {};
  if (filters.minHeightCm !== undefined) height.gte = filters.minHeightCm;
  if (filters.maxHeightCm !== undefined) height.lte = filters.maxHeightCm;
  if (height.gte === undefined && height.lte === undefined) return [];
  return [whenShown('heightCm', { heightCm: height })];
}

/** Verified (selfie on the lead photo, or Soul ID): the exact lead-photo check is in memory. */
function verifiedClauses(filters: FeedFilters): Clause[] {
  if (!filters.verifiedOnly || isFlexible(filters, 'verified')) return [];
  return [{ user: { OR: [{ photoVerified: true }, { soulIdVerified: true }] } }];
}

function distanceClauses(filters: FeedFilters, viewerPosition: GeoPoint | null | undefined) {
  if (
    isDistanceApplied(filters) &&
    !isFlexible(filters, 'distance') &&
    hasValidPosition(viewerPosition)
  ) {
    return [distanceBoundingBox(viewerPosition, filters.maxDistanceKm as number)];
  }
  return [];
}

/** Prisma `where` additions (to be used as `AND`). Empty when no filter applies. */
export function buildFilterWhere(
  { filters }: ResolvedFilters,
  viewerPosition: GeoPoint | null | undefined,
  now: Date = new Date()
): Clause[] {
  return [
    ...ageClauses(filters, now),
    ...listClauses(filters),
    ...heightClauses(filters),
    ...verifiedClauses(filters),
    ...distanceClauses(filters, viewerPosition),
  ];
}
