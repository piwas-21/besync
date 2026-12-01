import type { FeedFilterParams, FilterSource } from '../../../api/discover';

export const AGE_MIN = 18;
/** The age slider's top end means "80 and older": no upper limit. */
export const AGE_MAX = 80;
/** What the server calls "no upper age" (its own range is 18 to 100); sent only to override the Vault. */
export const AGE_WIRE_MAX = 100;
export const DISTANCE_MIN = 1;
/** 100 is "100+ km", shown as "No limit" (the server counts 100 as no limit and nothing is sent). */
export const DISTANCE_MAX = 100;
/** The height slider's ends mean "no limit" (the server accepts 100 to 250 cm). */
export const HEIGHT_MIN = 140;
export const HEIGHT_MAX = 210;
/** The server's own height bounds, used to check what is stored on the device. */
export const HEIGHT_SERVER_MIN = 100;
export const HEIGHT_SERVER_MAX = 250;
/** The one list value that turns a list filter off, also over the Vault. */
export const ANY = 'ANY';
/** At most this many dealbreakers, so the pool cannot collapse (the server checks it too). */
export const MAX_DEALBREAKERS = 3;

/**
 * The list preferences (same keys as the feed params). Interests have no row in the screen, but a
 * stored interests value is kept and sent as it is (the server still applies it).
 */
export const LIST_KEYS = [
  'intentions',
  'languages',
  'familyPlans',
  'smoking',
  'interests',
  'lookingFor',
  'education',
  'exercise',
  'drinking',
  'kids',
  'starSign',
  'cannabis',
] as const;
export type ListKey = (typeof LIST_KEYS)[number];

/**
 * The preferences in the order the screen lists them. `intentions` is "Looking for", `lookingFor`
 * "Qualities they value"; `height` is a
 * range; `verified` is a switch. Every one of them can be a dealbreaker.
 */
export const PREF_KEYS = [
  'intentions',
  'lookingFor',
  'familyPlans',
  'kids',
  'height',
  'languages',
  'education',
  'exercise',
  'drinking',
  'smoking',
  'cannabis',
  'starSign',
  'verified',
] as const;
export type PrefKey = (typeof PREF_KEYS)[number];

/** A row of the screen: the two basics that are sliders, or a preference. */
export type RowKey = 'age' | 'distance' | PrefKey;

/** What the person set in the sheet, saved on their account. Same shape as the feed params. */
export type FilterOverrides = FeedFilterParams;

/** What the sheet edits: every field has a value. */
export interface FilterDraft {
  minAge: number;
  maxAge: number;
  maxDistanceKm: number;
  minHeightCm: number;
  maxHeightCm: number;
  intentions: readonly string[];
  languages: readonly string[];
  familyPlans: readonly string[];
  smoking: readonly string[];
  interests: readonly string[];
  lookingFor: readonly string[];
  education: readonly string[];
  exercise: readonly string[];
  drinking: readonly string[];
  kids: readonly string[];
  starSign: readonly string[];
  cannabis: readonly string[];
  verifiedOnly: boolean;
  /** The preferences that are strict and mutual (at most 3). The others only rank people. */
  dealbreakers: readonly PrefKey[];
  /** Show others if the strict set runs out. */
  runOut: boolean;
}

/** The filters in effect, with where each came from. */
export interface FilterView {
  draft: FilterDraft;
  sources: Readonly<Partial<Record<string, FilterSource>>>;
  distanceUnavailable: boolean;
  /** The upper age as the source gave it (81 to 100 reads as "80+" in the draft but still caps the deck). */
  maxAgeRaw?: number;
}
