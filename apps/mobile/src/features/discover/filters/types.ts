import type { FeedFilterParams, FilterSource } from '../../../api/discover';

export const AGE_MIN = 18;
export const AGE_MAX = 100;
export const DISTANCE_MIN = 1;
/** 100 is "No limit" (the server counts 100+ km as 100). */
export const DISTANCE_MAX = 100;
/** The one list value that turns a list filter off, also over the Vault. */
export const ANY = 'ANY';

export const LIST_KEYS = ['intentions', 'languages', 'familyPlans', 'smoking'] as const;
export type ListKey = (typeof LIST_KEYS)[number];

/** What the person set in the sheet, kept per user on this device. Same shape as the feed params. */
export type FilterOverrides = FeedFilterParams;

/** What the sheet edits: every field has a value. */
export interface FilterDraft {
  minAge: number;
  maxAge: number;
  maxDistanceKm: number;
  intentions: readonly string[];
  languages: readonly string[];
  familyPlans: readonly string[];
  smoking: readonly string[];
}

/** The filters in effect, with where each came from. */
export interface FilterView {
  draft: FilterDraft;
  sources: Readonly<Partial<Record<string, FilterSource>>>;
  distanceUnavailable: boolean;
}
