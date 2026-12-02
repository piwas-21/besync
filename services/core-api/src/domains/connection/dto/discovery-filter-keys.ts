/**
 * The constants, keys and the parsed shape of the Discover filters (T-118, T-208, T-217). The
 * query DTO re-exports all of it, so importers keep using `discovery-filters.dto`.
 *
 * @module Connection/Discovery
 */

/** Mirrors the Prisma enum `DatingMode` (the "intention"). */
export const DATING_MODES = [
  'LONG_TERM_PARTNER',
  'LONG_TERM',
  'OPEN_TO_EITHER',
  'SHORT_TERM',
  'CASUAL',
  'FIGURING_OUT',
] as const;

export const FILTER_ANY = 'ANY';
export const FILTER_MIN_AGE = 18;
export const FILTER_MAX_AGE = 100;
/** 100 means "no limit" (the public distance is capped at 100 = "100+"). */
export const FILTER_MAX_DISTANCE_KM = 100;
export const MAX_INTENTIONS = 6;
export const MAX_LANGUAGES = 5;
export const MAX_FAMILY_PLANS = 4;
export const MAX_SMOKING = 4;
export const MAX_INTERESTS = 8;
export const MAX_EDUCATION = 5;
export const MAX_EXERCISE = 4;
export const MAX_DRINKING = 5;
export const MAX_KIDS = 2;
export const MAX_LOOKING_FOR = 6;
export const MAX_STAR_SIGNS = 12;
export const MAX_CANNABIS = 4;
/** At most this many dealbreakers, so the pool cannot collapse (T-217). */
export const MAX_DEALBREAKERS = 3;

/**
 * Filter keys that can be made flexible. `age`, `distance` and `height` cover their range; the
 * others are the list filters of the same name.
 */
export const FLEXIBLE_KEYS = [
  'age',
  'distance',
  'height',
  'intentions',
  'languages',
  'familyPlans',
  'smoking',
  'interests',
  'education',
  'exercise',
  'drinking',
  'kids',
  'lookingFor',
  'starSign',
  'cannabis',
  'verified',
] as const;
export type FlexibleKey = (typeof FLEXIBLE_KEYS)[number];

/** The preferences (everything but the basics, age and distance): the keys that can be a dealbreaker. */
export const DEALBREAKER_KEYS = FLEXIBLE_KEYS.filter(
  (k): k is Exclude<FlexibleKey, 'age' | 'distance'> => k !== 'age' && k !== 'distance'
);
export type DealbreakerKey = (typeof DEALBREAKER_KEYS)[number];

/** The filter values shared by the parsed query and the effective filters of a feed. */
export interface FilterValues {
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
}

/** The parsed query, as the service sees it. */
export interface DiscoveryFeedQuery extends FilterValues {
  verifiedOnly?: boolean;
  /** The soft keys. When absent they derive from `dealbreakers` (T-217). */
  flexible?: string[];
  /** The strict preference keys (T-217); every other active preference is soft when given. */
  dealbreakers?: string[];
  /** Widen age by up to 3 years and distance by up to 25 % when the strict set runs out. */
  runOut?: boolean;
  /** PUT only (T-228): preference keys whose saved value and dealbreaker are removed. */
  clear?: string[];
}
