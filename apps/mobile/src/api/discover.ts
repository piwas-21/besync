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
import { filtersApi, serializeFeedParams, type FeedFilterParams, type ListFilters } from './discoverFilters';

export { serializeFeedParams } from './discoverFilters';
export type { FeedFilterParams, FilterAccess, FilterCount, SavedFilterSettings } from './discoverFilters';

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

export interface DiscoveryFeedResponse {
  profiles: DiscoveryProfile[];
  remainingPicks: number;
  dailyLimit: number;
  /** Absent on servers that predate T-118. */
  filters?: FeedFiltersView;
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

  /** Count, read, save, reset and acknowledge the filters saved on the account (see ./discoverFilters). */
  ...filtersApi,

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
