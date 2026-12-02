/**
 * Distance between two people, as shown to users (T-114).
 *
 * The exact distance between two stored positions would let someone trilaterate a target from
 * three viewpoints. Public distance is therefore coarse on purpose:
 *   1. both positions are rounded to 2 decimals (a grid of about 1 km),
 *   2. the haversine distance of the rounded points is rounded to whole kilometres,
 *   3. 0 means "less than 1 km" and the value is capped at {@link MAX_PUBLIC_DISTANCE_KM}
 *      (100 means "100 km or more").
 * Coordinates themselves never appear in any public output.
 *
 * @module Common/Geo
 */

export interface GeoPoint {
  latitude?: number | null;
  longitude?: number | null;
}

const EARTH_RADIUS_KM = 6371;

/** 100 means "100+ km". */
export const MAX_PUBLIC_DISTANCE_KM = 100;

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/** Great-circle distance in kilometres between two valid (lat, lng) pairs. */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Whole kilometres, never negative, capped at {@link MAX_PUBLIC_DISTANCE_KM}. */
export function toPublicDistanceKm(distanceKm: number): number {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) return 0;
  return Math.min(MAX_PUBLIC_DISTANCE_KM, Math.round(distanceKm));
}

/** One coordinate on the ~1 km grid distance is computed on (also used to detect position changes). */
export const snapToDistanceGrid = (value: number) => Math.round(value * 100) / 100;
const roundTo2 = snapToDistanceGrid;

const isValidPoint = (
  point: GeoPoint | null | undefined
): point is { latitude: number; longitude: number } =>
  !!point &&
  typeof point.latitude === 'number' &&
  typeof point.longitude === 'number' &&
  Number.isFinite(point.latitude) &&
  Number.isFinite(point.longitude) &&
  Math.abs(point.latitude) <= 90 &&
  Math.abs(point.longitude) <= 180;

/**
 * The public distance between a viewer and a target, or undefined when either position is
 * missing (the field is then simply absent from the response).
 */
export function publicDistanceKm(
  viewer: GeoPoint | null | undefined,
  target: GeoPoint | null | undefined
): number | undefined {
  if (!isValidPoint(viewer) || !isValidPoint(target)) return undefined;
  const km = haversineKm(
    roundTo2(viewer.latitude),
    roundTo2(viewer.longitude),
    roundTo2(target.latitude),
    roundTo2(target.longitude)
  );
  return toPublicDistanceKm(km);
}
