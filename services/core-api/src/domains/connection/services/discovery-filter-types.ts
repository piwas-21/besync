/**
 * Types of the resolved Discover filters (T-118, T-217, T-228). `discovery-filters` re-exports
 * them, so importers keep their paths.
 *
 * @module Connection/Discovery
 */

import type { DealbreakerKey, FlexibleKey } from '../dto/discovery-filters.dto';

export type FilterSource = 'query';
export type ListKey =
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
export type FilterKey =
  'minAge' | 'maxAge' | 'maxDistanceKm' | 'minHeightCm' | 'maxHeightCm' | 'verifiedOnly' | ListKey;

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
  /** The active preferences that are strict (dealbreakers). */
  dealbreakers?: DealbreakerKey[];
  /** "Show others if I run out" widened age or distance to fill this page (T-217). */
  widened?: true;
  /** Premium keys ignored from this request because the caller has no Premium (T-228). */
  paused?: string[];
}

export interface ResolvedFilters {
  filters: FeedFilters;
}
