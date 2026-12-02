/**
 * Discovery API Client
 *
 * Mobile API client for the discovery feed.
 * Maps to backend: GET /discovery/feed, POST /discovery/like, POST /discovery/pass,
 * POST + GET /discovery/pass/undo
 */

import apiClient from './client';
import { reportEngagement } from '../features/notifications/engagement';
import type { PublicProfileDetails } from '../features/profileDetails/types';

export interface DiscoveryPhoto {
  /** Needed for a photo like (targetType 'photo'). Absent on servers that predate T-069. */
  id?: string;
  url: string;
  isPrimary: boolean;
  order: number;
}

export interface DiscoveryProfile {
  id: string;
  displayName: string;
  age: number;
  gender: string | null;
  bio: string | null;
  datingMode: string;
  photos: DiscoveryPhoto[];
  karmaScore: number;
  badges: string[];
  /** Only keys that are set (T-114). Absent on servers that predate T-114. */
  details?: PublicProfileDetails;
  /** Whole km, 0 = under 1 km, 100 = 100+ km; absent when either position is unknown (T-114). */
  distanceKm?: number;
}

/** Where an effective feed filter came from: the app's query (the Vault fallback is gone, T-222). */
export type FilterSource = 'query';

/** The list filters (comma-separated in the query; `['ANY']` turns one off). Same keys as the server. */
const FEED_LIST_KEYS = [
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
] as const;

type ListFilters<T> = { [K in (typeof FEED_LIST_KEYS)[number]]?: T };

/** The viewer's own effective feed filters, as the server applied them (T-118, T-208). Absent on older servers. */
export interface FeedFiltersView extends ListFilters<string[]> {
  minAge?: number;
  maxAge?: number;
  maxDistanceKm?: number;
  minHeightCm?: number;
  maxHeightCm?: number;
  verifiedOnly?: boolean;
  /** The filter keys that are soft: people who do not match come after those who do. */
  flexible?: string[];
  /** The preferences that are strict (dealbreakers) in this answer (T-217). */
  dealbreakers?: string[];
  /** The page was filled by widening age or distance ("Show others if I run out"). */
  widened?: boolean;
  sources?: Partial<Record<string, FilterSource>>;
  /** The viewer has no position, so the distance filter was not applied. */
  distanceUnavailable?: boolean;
  /** Premium filter keys the server ignored for this person (no Premium): their values stay saved, paused (T-228). Omitted when none. */
  paused?: string[];
}

/** The filters the app sends: only what the person set. A list of `['ANY']` turns that filter off. */
export interface FeedFilterParams extends ListFilters<readonly string[]> {
  minAge?: number;
  maxAge?: number;
  maxDistanceKm?: number;
  minHeightCm?: number;
  maxHeightCm?: number;
  verifiedOnly?: boolean;
  /** Up to 3 preference keys that are strict and mutual; the other preferences only rank (T-217). */
  dealbreakers?: readonly string[];
  /** Show others if the strict set runs out: age up to 3 years, distance up to 25 %. */
  runOut?: boolean;
}

/** The answer of GET /discovery/filters/count (T-217): rounded, capped, never a single profile. */
export interface FilterCount {
  /** Rounded up to a multiple of 5; 50 when `capped`; null when `few`. */
  count: number | null;
  /** Fewer than 5 people: one bucket, so 0 and 1 cannot be told apart. */
  few?: true;
  capped: boolean;
  /** When the count is low: the dealbreaker whose removal adds the most people. */
  advice?: { key: string; adds: number; atLeast: boolean };
  /** Premium filter keys the server ignored for this count (no Premium). */
  paused?: string[];
}

/** Which filters are Premium and whether this person has Premium (T-228): the server decides, the app never guesses. */
export interface FilterAccess {
  premiumKeys: readonly string[];
  premium: boolean;
}

/** The saved settings (GET/PUT /discovery/filters): the same values as the feed, as JSON. */
export interface SavedFilterSettings {
  filters: FeedFilterParams;
  dealbreakers: string[];
  runOut: boolean;
  /** Null when nothing was saved yet. */
  updatedAt: string | null;
  /** The old Vault was just moved in and the one-time notice was not shown yet (T-222). */
  migratedFromVault?: boolean;
  /** The Premium filter keys (T-228). Absent on older servers: nothing is Premium. */
  premiumKeys?: string[];
  /** The person has Premium now, by the server's own check. */
  premium?: boolean;
  /** Premium keys with a saved value or dealbreaker that is paused because Premium is not active. */
  paused?: string[];
}

export interface DiscoveryFeedResponse {
  profiles: DiscoveryProfile[];
  remainingPicks: number;
  dailyLimit: number;
  /** Absent on servers that predate T-118. */
  filters?: FeedFiltersView;
}

/** Query params of GET /discovery/feed: only set filters, lists as comma-separated text. */
export function serializeFeedParams(filters?: FeedFilterParams): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  if (!filters) return out;
  for (const key of ['minAge', 'maxAge', 'maxDistanceKm', 'minHeightCm', 'maxHeightCm'] as const) {
    const value = filters[key];
    if (value !== undefined) out[key] = value;
  }
  for (const key of FEED_LIST_KEYS) {
    const list = filters[key];
    if (list && list.length > 0) out[key] = list.join(',');
  }
  if (filters.verifiedOnly === true) out.verifiedOnly = 'true';
  // An explicit list (even an empty one: ANY) switches preferences to soft-by-default
  if (filters.dealbreakers) {
    out.dealbreakers = filters.dealbreakers.length > 0 ? filters.dealbreakers.join(',') : 'ANY';
  }
  if (filters.runOut === true) out.runOut = 'true';
  return out;
}

export type LikeTargetType = 'photo' | 'prompt' | 'voice';

/** What a like can carry: the thing that was liked and up to 300 code points of note. */
export interface LikeContent {
  targetType?: LikeTargetType;
  targetId?: string;
  /** Shown to the other person (and becomes the opening context on a match). */
  note?: string;
  /** Only the sender ever sees this. */
  privateNote?: string;
}

/** The liked photo or answer itself, as its owner published it (T-218). */
export type OpeningItem =
  | { type: 'photo'; url: string }
  | { type: 'prompt'; question: string; answer: string }
  | { type: 'voice'; question: string };

/**
 * Present on a match when one of the two likes carried a note or pointed at an item. Never the
 * private note. `note` is empty when the like only pointed at an item.
 */
export interface OpeningContext {
  fromUserId: string;
  note: string;
  target: { type: LikeTargetType; id: string | null } | null;
  /** Absent on older servers, or when the item no longer exists. */
  item?: OpeningItem;
  /** What made the match: a like (the default) or an accepted Sync Signal (T-225). */
  source?: 'like' | 'signal';
}

export interface LikeResponse {
  success: boolean;
  isMatch: boolean;
  matchId?: string;
  openingContext?: OpeningContext;
}

export interface LikeListTarget {
  type: LikeTargetType;
  id: string | null;
}

export interface SentLike {
  id: string;
  toUserId: string;
  createdAt: string;
  expiresAt: string;
  target: LikeListTarget | null;
  note: string | null;
  privateNote: string | null;
}

/** 404 codes of an undo: nothing to take back, or that person can no longer be shown (T-120). */
export const NOTHING_TO_UNDO = 'NOTHING_TO_UNDO';
export const UNDO_UNAVAILABLE = 'UNDO_UNAVAILABLE';

/** Drops empty and blank fields so the server never sees `note: ""`. */
const compactContent = (content: LikeContent | undefined): LikeContent => {
  const out: LikeContent = {};
  if (!content) return out;
  if (content.targetType) out.targetType = content.targetType;
  if (content.targetId?.trim()) out.targetId = content.targetId;
  if (content.note?.trim()) out.note = content.note.trim();
  if (content.privateNote?.trim()) out.privateNote = content.privateNote.trim();
  return out;
};

export const discoveryApi = {
  /**
   * Get the discovery feed (card stack), optionally narrowed by the person's own filters (T-118).
   */
  getFeed: async (filters?: FeedFilterParams): Promise<DiscoveryFeedResponse> => {
    const params = serializeFeedParams(filters);
    const response = await apiClient.get<DiscoveryFeedResponse>('/discovery/feed', { params });
    return response.data;
  },

  /** "Show N people": the approximate count for a filter set (T-217). */
  countFilters: async (filters?: FeedFilterParams, signal?: AbortSignal): Promise<FilterCount> => {
    const response = await apiClient.get<FilterCount>('/discovery/filters/count', {
      params: serializeFeedParams(filters),
      signal,
    });
    return response.data;
  },

  /** The filters saved on the account (T-217). */
  getFilterSettings: async (): Promise<SavedFilterSettings> => {
    const response = await apiClient.get<SavedFilterSettings>('/discovery/filters');
    return response.data;
  },

  /**
   * Replace the saved filters; the server keeps at most 3 dealbreakers. A person without Premium
   * never sends Premium values: `clear` names the paused keys they removed (T-228).
   */
  saveFilterSettings: async (filters: FeedFilterParams, clear?: readonly string[]): Promise<SavedFilterSettings> => {
    const body = clear && clear.length > 0 ? { ...filters, clear } : filters;
    const response = await apiClient.put<SavedFilterSettings>('/discovery/filters', body);
    return response.data;
  },

  /** The "we moved your Vault preferences" line was shown: never show it again. */
  acknowledgeVaultNotice: async (): Promise<void> => {
    await apiClient.post('/discovery/filters/notice-ack');
  },

  resetFilterSettings: async (): Promise<void> => {
    await apiClient.delete('/discovery/filters');
  },

  /**
   * Like a profile, optionally a specific photo / prompt / voice and with a note.
   */
  like: async (toUserId: string, content?: LikeContent): Promise<LikeResponse> => {
    const response = await apiClient.post<LikeResponse>('/discovery/like', {
      toUserId,
      ...compactContent(content),
    });
    reportEngagement(response.data.isMatch ? 'match' : 'like');
    return response.data;
  },

  /** Likes you sent that are still open. */
  getSentLikes: async (): Promise<SentLike[]> => {
    const response = await apiClient.get<{ likes: SentLike[] }>('/discovery/likes/sent');
    return response.data.likes;
  },

  /**
   * Pass on a profile
   */
  pass: async (toUserId: string): Promise<{ success: boolean }> => {
    const response = await apiClient.post<{ success: boolean }>('/discovery/pass', { toUserId });
    return response.data;
  },

  /** Take back the last pass (free, one step). Resolves the profile to put back on top. */
  undoPass: async (): Promise<DiscoveryProfile> => {
    const response = await apiClient.post<{ profile: DiscoveryProfile }>('/discovery/pass/undo');
    return response.data.profile;
  },
};
