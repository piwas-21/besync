import type { FeedFilterParams, FilterSource } from '../../../api/discover';

export const AGE_MIN = 18;
export const AGE_MAX = 100;
export const DISTANCE_MIN = 1;
/** 100 is "No limit" (the server counts 100+ km as 100). */
export const DISTANCE_MAX = 100;
/** The height slider's ends mean "no limit" (the server accepts 100 to 250 cm). */
export const HEIGHT_MIN = 140;
export const HEIGHT_MAX = 210;
/** The server's own height bounds, used to check what is stored on the device. */
export const HEIGHT_SERVER_MIN = 100;
export const HEIGHT_SERVER_MAX = 250;
/** The one list value that turns a list filter off, also over the Vault. */
export const ANY = 'ANY';

/** Same keys as the feed params (api/discover.ts); kept here so tests that mock the API still load. */
export const LIST_KEYS = [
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
] as const;
export type ListKey = (typeof LIST_KEYS)[number];

/** Filters whose strictness can be switched: the three ranges and every list (same keys as the server). */
export const FLEXIBLE_KEYS = ['age', 'distance', 'height', ...LIST_KEYS] as const;
export type FlexibleKey = (typeof FLEXIBLE_KEYS)[number];

/** What the person set in the sheet, kept per user on this device. Same shape as the feed params. */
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
  education: readonly string[];
  exercise: readonly string[];
  drinking: readonly string[];
  kids: readonly string[];
  lookingFor: readonly string[];
  starSign: readonly string[];
  verifiedOnly: boolean;
  /** The filters that are soft: people who do not match are ranked after, not hidden. */
  flexible: readonly FlexibleKey[];
}

/** The filters in effect, with where each came from. */
export interface FilterView {
  draft: FilterDraft;
  sources: Readonly<Partial<Record<string, FilterSource>>>;
  distanceUnavailable: boolean;
}
