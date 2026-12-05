/**
 * Received-likes API client (T-119, T-221).
 * Maps to backend: GET /discovery/likes/received/summary (any user: count and what was liked),
 * GET /discovery/likes/received/next (any user: the next like, one at a time, with the person, the
 * liked item and the comment), POST .../:id/like-back and .../:id/dismiss (any user), and
 * GET /discovery/likes/received (Premium: the whole list at once).
 */

import apiClient from './client';
import { reportEngagement } from '../features/notifications/engagement';
import type { LikeListTarget, LikeResponse } from './discover';

/** Public details of the person who liked you, embedded in the Premium list (no profile call). */
export interface Liker {
  id: string;
  displayName: string;
  age: number | null;
  photoUrl: string | null;
  verified: boolean;
}

export interface ReceivedLike {
  id: string;
  fromUserId: string;
  createdAt: string;
  expiresAt: string;
  target: LikeListTarget | null;
  note: string | null;
  liker: Liker;
}

/** One live like as a free user sees it: what was liked on MY profile, nothing about who. */
export interface LikesSummaryItem {
  target: LikeListTarget | null;
}

export interface LikesSummary {
  count: number;
  /** True when the caller has a pass: the list shows who. */
  identityVisible: boolean;
  items: LikesSummaryItem[];
  /**
   * True when `count` is more than the `items` returned (the server caps the lists, T-197).
   * Missing on an older server: treated as false.
   */
  truncated?: boolean;
}

/** The next like for the one-at-a-time view. `like` is null when nobody is waiting. */
export interface NextLike {
  like: ReceivedLike | null;
  /** Everybody waiting, including `like`. */
  count: number;
}

export const likesApi = {
  getSummary: async (): Promise<LikesSummary> => {
    const response = await apiClient.get<LikesSummary>('/discovery/likes/received/summary');
    return response.data;
  },

  /** Premium only: 403 PREMIUM_REQUIRED otherwise. */
  getReceived: async (): Promise<ReceivedLike[]> => {
    const response = await apiClient.get<{ likes: ReceivedLike[] }>('/discovery/likes/received');
    return response.data.likes;
  },

  /** Any user: the next like (comments first, then newest), or `{ like: null }`. */
  getNext: async (): Promise<NextLike> => {
    const response = await apiClient.get<NextLike>('/discovery/likes/received/next');
    return response.data;
  },

  /** Like back a received like. Spends no daily like; a match comes back as `isMatch`. */
  likeBack: async (likeId: string): Promise<LikeResponse> => {
    const response = await apiClient.post<LikeResponse>(
      `/discovery/likes/received/${encodeURIComponent(likeId)}/like-back`,
    );
    reportEngagement(response.data.isMatch ? 'match' : 'like');
    return response.data;
  },

  /** "Not for me". Always 204; the server then leaves that like out of the count and the stream. */
  dismiss: async (likeId: string): Promise<void> => {
    await apiClient.post(`/discovery/likes/received/${encodeURIComponent(likeId)}/dismiss`);
  },
};
