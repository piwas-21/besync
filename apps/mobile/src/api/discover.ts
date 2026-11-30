/**
 * Discovery API Client
 *
 * Mobile API client for the discovery feed.
 * Maps to backend: GET /discovery/feed, POST /discovery/like, POST /discovery/pass,
 * POST + GET /discovery/pass/undo
 */

import apiClient from './client';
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

/** Where an effective feed filter came from: the app's query, or the viewer's Vault dealbreaker (T-118). */
export type FilterSource = 'query' | 'vault';

/** The viewer's own effective feed filters, as the server applied them (T-118). Absent on older servers. */
export interface FeedFiltersView {
  minAge?: number;
  maxAge?: number;
  maxDistanceKm?: number;
  intentions?: string[];
  languages?: string[];
  familyPlans?: string[];
  smoking?: string[];
  sources?: Partial<Record<string, FilterSource>>;
  /** The viewer has no position, so the distance filter was not applied. */
  distanceUnavailable?: boolean;
}

/** The filters the app sends: only what the person set. A list of `['ANY']` turns that filter off. */
export interface FeedFilterParams {
  minAge?: number;
  maxAge?: number;
  maxDistanceKm?: number;
  intentions?: readonly string[];
  languages?: readonly string[];
  familyPlans?: readonly string[];
  smoking?: readonly string[];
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
  if (filters.minAge !== undefined) out.minAge = filters.minAge;
  if (filters.maxAge !== undefined) out.maxAge = filters.maxAge;
  if (filters.maxDistanceKm !== undefined) out.maxDistanceKm = filters.maxDistanceKm;
  for (const key of ['intentions', 'languages', 'familyPlans', 'smoking'] as const) {
    const list = filters[key];
    if (list && list.length > 0) out[key] = list.join(',');
  }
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

/** Present on a match when one of the two likes carried a note. Never the private note. */
export interface OpeningContext {
  fromUserId: string;
  note: string;
  target: { type: LikeTargetType; id: string | null } | null;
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

export interface ReceivedLike {
  id: string;
  fromUserId: string;
  createdAt: string;
  expiresAt: string;
  target: LikeListTarget | null;
  note: string | null;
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

  /**
   * Like a profile, optionally a specific photo / prompt / voice and with a note.
   */
  like: async (toUserId: string, content?: LikeContent): Promise<LikeResponse> => {
    const response = await apiClient.post<LikeResponse>('/discovery/like', {
      toUserId,
      ...compactContent(content),
    });
    return response.data;
  },

  /** Likes you received (Premium: 403 PREMIUM_REQUIRED otherwise). */
  getReceivedLikes: async (): Promise<ReceivedLike[]> => {
    const response = await apiClient.get<{ likes: ReceivedLike[] }>('/discovery/likes/received');
    return response.data.likes;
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

  /** Whether there is a pass to take back (also after an app restart). Does not spend the step. */
  getUndoAvailability: async (): Promise<boolean> => {
    const response = await apiClient.get<{ available: boolean }>('/discovery/pass/undo');
    return response.data.available === true;
  },
};
