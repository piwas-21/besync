/**
 * Discover filters (T-118): merge query params with the Vault, Prisma where, exact public checks.
 *
 * - Query params win; a filter not given falls back to the viewer's Vault dealbreaker (age,
 *   intentions, smoking). `ANY` switches a filter off, also against the Vault.
 * - Set filters are strict (unset candidate fields are excluded). Only the Vault-derived
 *   smoking filter lets unset smoking through, because the Vault was never applied before.
 * - Distance compares exactly the public snapped `distanceKm` (D4). The DB only gets a
 *   latitude/longitude bounding box with margin; the exact value is checked in memory.
 * - Religion and politics are not query filters and never appear here (the Vault has no such
 *   dealbreaker yet; when it does they may only match values the other person made visible).
 * - T-219 hidden values: a key in the candidate's `hiddenFields`, or a PREFER_NOT_TO_SAY value, is
 *   UNSET for other people's filters and ranking. A strict filter on it excludes the candidate, a
 *   flexible filter counts a miss, and the lenient Vault smoking path treats it like null. A hidden
 *   field is never matched, whatever its value (no "use for matching" opt-in).
 * - T-208 flexible filters (`flexible` names the soft keys): a flexible filter never excludes. It
 *   stays out of the Prisma `where`, and candidates that miss it are ranked after those that
 *   match (stable, so the karma order is kept within each group).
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
  DEALBREAKER_KEYS,
  FILTER_MAX_AGE,
  FILTER_MAX_DISTANCE_KM,
  FILTER_MIN_AGE,
  FLEXIBLE_KEYS,
  type DealbreakerKey,
  type DiscoveryFeedQuery,
  type FlexibleKey,
} from '../dto/discovery-filters.dto';
import type { DealbreakersDto } from '../dto/vault.dto';
import { isPhotoVerified, pickLeadPhoto } from '../../identity/services/photo-verification';
import { calculateAge } from './discovery-profile';

export type FilterSource = 'query' | 'vault';
type ListKey =
  | 'intentions'
  | 'languages'
  | 'familyPlans'
  | 'smoking'
  | 'interests'
  | 'education'
  | 'exercise'
  | 'drinking'
  | 'kids'
  | 'lookingFor'
  | 'starSign'
  | 'cannabis';
type FilterKey =
  'minAge' | 'maxAge' | 'maxDistanceKm' | 'minHeightCm' | 'maxHeightCm' | 'verifiedOnly' | ListKey;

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
const LIST_KEYS = Object.keys(LIST_COLUMNS) as ListKey[];

/** The effective filters echoed in the feed response: the viewer's own values only. */
export interface FeedFilters {
  minAge?: number;
  maxAge?: number;
  maxDistanceKm?: number;
  intentions?: string[];
  languages?: string[];
  familyPlans?: string[];
  smoking?: string[];
  interests?: string[];
  minHeightCm?: number;
  maxHeightCm?: number;
  education?: string[];
  exercise?: string[];
  drinking?: string[];
  kids?: string[];
  lookingFor?: string[];
  starSign?: string[];
  cannabis?: string[];
  verifiedOnly?: true;
  /** The flexible keys that have an active filter (soft: they rank, they do not exclude). */
  flexible?: FlexibleKey[];
  sources: Partial<Record<FilterKey, FilterSource>>;
  /** The viewer has no position, so the distance filter was not applied. */
  distanceUnavailable?: true;
  /** The active preferences that are strict (dealbreakers; Vault ones included). */
  dealbreakers?: DealbreakerKey[];
  /** "Show others if I run out" widened age or distance to fill this page (T-217). */
  widened?: true;
}

export interface ResolvedFilters {
  filters: FeedFilters;
  /** Smoking came from the Vault: candidates without smoking set still pass (D3). */
  smokingLenient: boolean;
}

/** The stored value that means "no answer" (never matched, like null). */
const PREFER_NOT_TO_SAY = 'PREFER_NOT_TO_SAY';

/** Matches only candidates who show `key` (it is not in their hiddenFields) and whose column meets `cond`. */
const whenShown = (key: string, column: Record<string, unknown>) => ({
  AND: [{ NOT: { hiddenFields: { has: key } } }, column],
});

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

export const isListFilter = (v: string[] | undefined): v is string[] =>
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

  for (const key of LIST_KEYS) {
    const given = query[key];
    if (isListFilter(given)) {
      filters[key] = unique(given);
      sources[key] = 'query';
    }
  }

  // Height has no Vault source: the query is all there is.
  let minHeightCm = query.minHeightCm;
  let maxHeightCm = query.maxHeightCm;
  if (minHeightCm !== undefined && maxHeightCm !== undefined && minHeightCm > maxHeightCm) {
    minHeightCm = undefined;
    maxHeightCm = undefined;
  }
  if (minHeightCm !== undefined) {
    filters.minHeightCm = minHeightCm;
    sources.minHeightCm = 'query';
  }
  if (maxHeightCm !== undefined) {
    filters.maxHeightCm = maxHeightCm;
    sources.maxHeightCm = 'query';
  }
  if (query.verifiedOnly === true) {
    filters.verifiedOnly = true;
    sources.verifiedOnly = 'query';
  }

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
  const flexible = activeFlexibleKeys(requestedSoftKeys(query), filters);
  if (flexible.length > 0) filters.flexible = flexible;
  const strict = DEALBREAKER_KEYS.filter((k) => isKeyActive(filters, k) && !flexible.includes(k));
  // Echoed only for a request that names its dealbreakers; Vault-sourced filters say so in `sources`
  if (query.dealbreakers !== undefined && strict.length > 0) filters.dealbreakers = strict;
  return { filters, smokingLenient };
}

/**
 * The soft keys the request asks for: an explicit `flexible` wins; otherwise, when `dealbreakers`
 * is given (T-217), every preference that is not a dealbreaker. No `dealbreakers` = all strict.
 */
function requestedSoftKeys(query: DiscoveryFeedQuery): string[] | undefined {
  if (query.flexible !== undefined) return query.flexible;
  if (query.dealbreakers === undefined) return undefined;
  const strict = new Set(isListFilter(query.dealbreakers) ? query.dealbreakers : []);
  return DEALBREAKER_KEYS.filter((k) => !strict.has(k));
}

/** Does the resolved filter set have a real value for this key? */
export function isKeyActive(f: FeedFilters, key: FlexibleKey): boolean {
  if (key === 'age') return f.minAge !== undefined || f.maxAge !== undefined;
  if (key === 'distance') return isDistanceApplied(f);
  if (key === 'height') return f.minHeightCm !== undefined || f.maxHeightCm !== undefined;
  if (key === 'verified') return f.verifiedOnly === true;
  return f[key] !== undefined;
}

/** The requested flexible keys that have an active filter, in the canonical order. */
function activeFlexibleKeys(requested: string[] | undefined, f: FeedFilters): FlexibleKey[] {
  if (!isListFilter(requested)) return [];
  const asked = new Set(requested);
  return FLEXIBLE_KEYS.filter((key) => asked.has(key) && isKeyActive(f, key));
}

const isFlexible = (f: FeedFilters, key: FlexibleKey) => f.flexible?.includes(key) === true;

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
  return (
    isDistanceApplied(f) ||
    f.minAge !== undefined ||
    f.maxAge !== undefined ||
    f.verifiedOnly === true ||
    (f.flexible?.length ?? 0) > 0
  );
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
  if (!isFlexible(filters, 'age')) {
    const dob: { lte?: Date; gt?: Date } = {};
    if (filters.minAge !== undefined) dob.lte = yearsAgo(now, filters.minAge, 1);
    if (filters.maxAge !== undefined) dob.gt = yearsAgo(now, filters.maxAge + 1, -1);
    if (dob.lte || dob.gt) clauses.push({ dateOfBirth: dob });
  }

  for (const key of LIST_KEYS) {
    const values = filters[key];
    if (!values || isFlexible(filters, key)) continue;
    const { column, array } = LIST_COLUMNS[key];
    const condition = array ? { hasSome: values } : { in: values };
    // The intention (datingMode) is not a detail a person can hide.
    const shown =
      key === 'intentions' ? { [column]: condition } : whenShown(column, { [column]: condition });
    clauses.push(
      key === 'smoking' && smokingLenient
        ? {
            // Unset passes: no value, a hidden value, or "prefer not to say".
            OR: [
              shown,
              { [column]: null },
              { hiddenFields: { has: column } },
              { [column]: PREFER_NOT_TO_SAY },
            ],
          }
        : shown
    );
  }

  if (!isFlexible(filters, 'height')) {
    const height: { gte?: number; lte?: number } = {};
    if (filters.minHeightCm !== undefined) height.gte = filters.minHeightCm;
    if (filters.maxHeightCm !== undefined) height.lte = filters.maxHeightCm;
    if (height.gte !== undefined || height.lte !== undefined)
      clauses.push(whenShown('heightCm', { heightCm: height }));
  }

  // Verified (selfie on the lead photo, or Soul ID): the exact lead-photo check is in memory
  if (filters.verifiedOnly && !isFlexible(filters, 'verified')) {
    clauses.push({ user: { OR: [{ photoVerified: true }, { soulIdVerified: true }] } });
  }

  if (
    isDistanceApplied(filters) &&
    !isFlexible(filters, 'distance') &&
    hasValidPosition(viewerPosition)
  ) {
    clauses.push(distanceBoundingBox(viewerPosition, filters.maxDistanceKm as number));
  }
  return clauses;
}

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

function listMatches(c: FilterCandidate, f: FeedFilters, key: ListKey, lenient: boolean): boolean {
  const wanted = f[key];
  if (!wanted) return true;
  const { column, array } = LIST_COLUMNS[key];
  const value = c[column];
  // Unset: no value, a hidden key, or "prefer not to say".
  if (value === null || value === undefined || value === PREFER_NOT_TO_SAY || isHidden(c, column)) {
    return key === 'smoking' && lenient;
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

/**
 * How many flexible filters the candidate misses (0 = a full match). The page is ordered by
 * this (stable), so matches come first and the others follow.
 */
export function flexibleMisses(
  candidate: FilterCandidate,
  filters: FeedFilters,
  viewerPosition: GeoPoint | null | undefined,
  smokingLenient = false
): number {
  let misses = 0;
  for (const key of filters.flexible ?? []) {
    const ok =
      key === 'age'
        ? ageMatches(candidate, filters)
        : key === 'distance'
          ? distanceMatches(candidate, filters, viewerPosition)
          : key === 'height'
            ? heightMatches(candidate, filters)
            : key === 'verified'
              ? isVerified(candidate)
              : listMatches(candidate, filters, key, smokingLenient);
    if (!ok) misses++;
  }
  return misses;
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

/** "Show others if I run out" (T-217): age widens by up to this many years each way. */
export const RUN_OUT_AGE_YEARS = 3;
/** ...and distance by up to this share (25 %), never past the "no limit" value. */
export const RUN_OUT_DISTANCE_FACTOR = 1.25;

/**
 * The same filters with the basics widened a little (a new object). Preferences, strict or soft,
 * are untouched, so a dealbreaker is never relaxed.
 */
export function widenFilters(filters: FeedFilters): FeedFilters {
  const widened: FeedFilters = { ...filters, widened: true };
  if (filters.minAge !== undefined) {
    widened.minAge = Math.max(FILTER_MIN_AGE, filters.minAge - RUN_OUT_AGE_YEARS);
  }
  if (filters.maxAge !== undefined) {
    widened.maxAge = Math.min(FILTER_MAX_AGE, filters.maxAge + RUN_OUT_AGE_YEARS);
  }
  if (isDistanceFilterOn(filters)) {
    widened.maxDistanceKm = Math.min(
      FILTER_MAX_DISTANCE_KM,
      Math.ceil((filters.maxDistanceKm as number) * RUN_OUT_DISTANCE_FACTOR)
    );
  }
  return widened;
}

/** True when widening would change anything (a bound that can still move). */
export function canWiden(filters: FeedFilters): boolean {
  const w = widenFilters(filters);
  return (
    w.minAge !== filters.minAge ||
    w.maxAge !== filters.maxAge ||
    (isDistanceApplied(filters) && w.maxDistanceKm !== filters.maxDistanceKm)
  );
}
