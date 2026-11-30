/**
 * Discover filters (T-118): merge query params with the Vault, Prisma where, exact public checks.
 *
 * - Query params win; a filter not given falls back to the viewer's Vault dealbreaker (age,
 *   intentions, smoking). `ANY` switches a filter off, also against the Vault.
 * - Set filters are strict (unset candidate fields are excluded). Only the Vault-derived
 *   smoking filter lets unset smoking through, because the Vault was never applied before.
 * - Distance compares exactly the public snapped `distanceKm` (D4). The DB only gets a
 *   latitude/longitude bounding box with margin; the exact value is checked in memory.
 * - Religion and politics are not filterable and never appear here.
 *
 * @module Connection/Discovery
 */

import type { Logger } from '@nestjs/common';
import {
  MAX_PUBLIC_DISTANCE_KM,
  publicDistanceKm,
  type GeoPoint,
} from '../../../common/geo/distance';
import {
  DATING_MODES,
  FILTER_ANY,
  FILTER_MAX_DISTANCE_KM,
  type DiscoveryFeedQuery,
} from '../dto/discovery-filters.dto';
import type { DealbreakersDto } from '../dto/vault.dto';
import { calculateAge } from './discovery-profile';

export type FilterSource = 'query' | 'vault';
type FilterKey =
  'minAge' | 'maxAge' | 'maxDistanceKm' | 'intentions' | 'languages' | 'familyPlans' | 'smoking';

/** The effective filters echoed in the feed response: the viewer's own values only. */
export interface FeedFilters {
  minAge?: number;
  maxAge?: number;
  maxDistanceKm?: number;
  intentions?: string[];
  languages?: string[];
  familyPlans?: string[];
  smoking?: string[];
  sources: Partial<Record<FilterKey, FilterSource>>;
  /** The viewer has no position, so the distance filter was not applied. */
  distanceUnavailable?: true;
}

export interface ResolvedFilters {
  filters: FeedFilters;
  /** Smoking came from the Vault: candidates without smoking set still pass (D3). */
  smokingLenient: boolean;
}

const VAULT_SMOKING_ALLOWED = ['NEVER', 'TRYING_TO_QUIT'];

/** Candidates fetched per page when filters are checked in memory (page is 10; bounded). */
export const FILTERED_FETCH_SIZE = 30;
/** At most this many batches of {@link FILTERED_FETCH_SIZE} are scanned to fill a page. */
export const MAX_FILTER_BATCHES = 3;
/**
 * Extra km around the distance: public positions are snapped to 2 decimals (up to ~0.8 km
 * per point, ~1.6 km for two) and the public value is rounded to whole km (0.5): worst case
 * ~2.08 km, so 2.2 km keeps a small safety factor. No extra degree pad (it would make a
 * 1 km filter scan a ~5 km box).
 */
export const DISTANCE_BOX_MARGIN_KM = 2.2;
const EARTH_RADIUS_KM = 6371;

const isListFilter = (v: string[] | undefined): v is string[] =>
  Array.isArray(v) && !(v.length === 1 && v[0] === FILTER_ANY);
const unique = (values: string[]) => Array.from(new Set(values));
const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function vaultAge(d: DealbreakersDto | null): { minAge?: number; maxAge?: number } {
  const physical = d?.physical;
  const ok = (v: unknown): v is number => isFiniteNumber(v) && v >= 18 && v <= 100;
  return {
    minAge: ok(physical?.minAge) ? physical.minAge : undefined,
    maxAge: ok(physical?.maxAge) ? physical.maxAge : undefined,
  };
}

function vaultIntentions(d: DealbreakersDto | null): string[] | undefined {
  const goals = d?.values?.relationshipGoals;
  if (!Array.isArray(goals)) return undefined;
  const valid = unique(
    goals.filter((g): g is string => typeof g === 'string' && DATING_MODES.some((m) => m === g))
  );
  return valid.length > 0 ? valid : undefined;
}

/** Merge the query with the Vault dealbreakers (D1, D2, D3, D5). */
export function resolveFeedFilters(
  query: DiscoveryFeedQuery,
  vault: DealbreakersDto | null,
  viewerPosition: GeoPoint | null | undefined
): ResolvedFilters {
  const sources: FeedFilters['sources'] = {};
  const filters: FeedFilters = { sources };

  // Age: the Vault fills only the bound the query leaves out, and never contradicts it.
  const fromVault = vaultAge(vault);
  let minAge = query.minAge;
  let maxAge = query.maxAge;
  if (minAge !== undefined) sources.minAge = 'query';
  if (maxAge !== undefined) sources.maxAge = 'query';
  if (minAge === undefined && fromVault.minAge !== undefined) {
    if (maxAge === undefined || fromVault.minAge <= maxAge) {
      minAge = fromVault.minAge;
      sources.minAge = 'vault';
    }
  }
  if (maxAge === undefined && fromVault.maxAge !== undefined) {
    if (minAge === undefined || fromVault.maxAge >= minAge) {
      maxAge = fromVault.maxAge;
      sources.maxAge = 'vault';
    }
  }
  if (minAge !== undefined) filters.minAge = minAge;
  if (maxAge !== undefined) filters.maxAge = maxAge;

  if (query.maxDistanceKm !== undefined) {
    filters.maxDistanceKm = query.maxDistanceKm;
    sources.maxDistanceKm = 'query';
  }

  const pickList = (key: 'intentions' | 'languages' | 'familyPlans' | 'smoking') => {
    const given = query[key];
    if (isListFilter(given)) {
      filters[key] = unique(given);
      sources[key] = 'query';
    }
  };
  pickList('languages');
  pickList('familyPlans');
  pickList('intentions');
  pickList('smoking');

  if (query.intentions === undefined) {
    const v = vaultIntentions(vault);
    if (v) {
      filters.intentions = v;
      sources.intentions = 'vault';
    }
  }

  let smokingLenient = false;
  if (query.smoking === undefined && vault?.lifestyle?.acceptSmokers === false) {
    filters.smoking = [...VAULT_SMOKING_ALLOWED];
    sources.smoking = 'vault';
    smokingLenient = true;
  }

  if (isDistanceFilterOn(filters) && !hasValidPosition(viewerPosition)) {
    filters.distanceUnavailable = true;
  }
  return { filters, smokingLenient };
}

const hasValidPosition = (
  p: GeoPoint | null | undefined
): p is { latitude: number; longitude: number } =>
  !!p &&
  isFiniteNumber(p.latitude) &&
  isFiniteNumber(p.longitude) &&
  Math.abs(p.latitude) <= 90 &&
  Math.abs(p.longitude) <= 180;

/** A real limit was requested (100 = no limit). */
const isDistanceFilterOn = (f: FeedFilters) =>
  f.maxDistanceKm !== undefined && f.maxDistanceKm < FILTER_MAX_DISTANCE_KM;

const isDistanceApplied = (f: FeedFilters) => isDistanceFilterOn(f) && !f.distanceUnavailable;

/** True when the page needs the in-memory exact check (and so an over-fetch). */
export function needsInMemoryCheck(f: FeedFilters): boolean {
  return isDistanceApplied(f) || f.minAge !== undefined || f.maxAge !== undefined;
}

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
  if (!(Math.abs(ratio) < 1)) return { latitude };
  const dLng = (Math.asin(ratio) * 180) / Math.PI;
  if (viewer.longitude - dLng < -180 || viewer.longitude + dLng > 180) return { latitude };
  return {
    latitude,
    longitude: { gte: viewer.longitude - dLng, lte: viewer.longitude + dLng },
  };
}

/** Prisma `where` additions (to be used as `AND`). Empty when no filter applies. */
export function buildFilterWhere(
  { filters, smokingLenient }: ResolvedFilters,
  viewerPosition: GeoPoint | null | undefined,
  now: Date = new Date()
): Record<string, unknown>[] {
  const clauses: Record<string, unknown>[] = [];

  // Age -> dateOfBirth range, one day looser than exact; the exact age is checked in memory.
  const dob: { lte?: Date; gt?: Date } = {};
  if (filters.minAge !== undefined) dob.lte = yearsAgo(now, filters.minAge, 1);
  if (filters.maxAge !== undefined) dob.gt = yearsAgo(now, filters.maxAge + 1, -1);
  if (dob.lte || dob.gt) clauses.push({ dateOfBirth: dob });

  if (filters.intentions) clauses.push({ datingMode: { in: filters.intentions } });
  if (filters.languages) clauses.push({ languages: { hasSome: filters.languages } });
  if (filters.familyPlans) clauses.push({ kidsWants: { in: filters.familyPlans } });
  if (filters.smoking) {
    clauses.push(
      smokingLenient
        ? { OR: [{ smoking: { in: filters.smoking } }, { smoking: null }] }
        : { smoking: { in: filters.smoking } }
    );
  }

  if (isDistanceApplied(filters) && hasValidPosition(viewerPosition)) {
    clauses.push(distanceBoundingBox(viewerPosition, filters.maxDistanceKm as number));
  }
  return clauses;
}

interface FilterCandidate extends GeoPoint {
  dateOfBirth: Date;
}

/**
 * The exact checks the database cannot do: age as shown on the card and the public snapped
 * distance. A candidate without a position never passes an applied distance filter.
 */
export function matchesPublicFilters(
  candidate: FilterCandidate,
  filters: FeedFilters,
  viewerPosition: GeoPoint | null | undefined
): boolean {
  if (filters.minAge !== undefined || filters.maxAge !== undefined) {
    const age = calculateAge(candidate.dateOfBirth);
    if (filters.minAge !== undefined && age < filters.minAge) return false;
    if (filters.maxAge !== undefined && age > filters.maxAge) return false;
  }
  if (isDistanceApplied(filters)) {
    const km = publicDistanceKm(viewerPosition, candidate);
    if (km === undefined || km > (filters.maxDistanceKm ?? MAX_PUBLIC_DISTANCE_KM)) return false;
  }
  return true;
}

/**
 * Read and decrypt the viewer's Vault dealbreakers. Never fails the feed: no Vault, an empty
 * Vault or a decryption error all mean "no Vault filters". Only the user id and a generic
 * message are logged, never contents.
 */
export async function readVaultDealbreakers(
  vault: { getVault(userId: string): Promise<{ dealbreakers: DealbreakersDto } | null> },
  userId: string,
  logger: Pick<Logger, 'warn'>
): Promise<DealbreakersDto | null> {
  try {
    const row = await vault.getVault(userId);
    const d = row?.dealbreakers;
    return d && typeof d === 'object' ? d : null;
  } catch {
    logger.warn(`Vault not available for filters (user ${userId}); feed continues without it`);
    return null;
  }
}

/** Whether the Vault could add anything (skips the decrypt when every Vault key is set). */
export function vaultMayApply(query: DiscoveryFeedQuery): boolean {
  return (
    query.minAge === undefined ||
    query.maxAge === undefined ||
    query.intentions === undefined ||
    query.smoking === undefined
  );
}
