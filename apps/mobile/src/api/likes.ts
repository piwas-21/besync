/**
 * Received-likes API client (T-119).
 * Maps to backend: GET /discovery/likes/received/summary (any user: count and what was liked,
 * never who) and GET /discovery/likes/received (Premium: the people, with public details embedded).
 */

import apiClient from './client';
import type { LikeListTarget } from './discover';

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

  /** Premium only: "Not for me". Always 204; the server then leaves that like out of the count. */
  dismiss: async (likeId: string): Promise<void> => {
    await apiClient.post(`/discovery/likes/received/${encodeURIComponent(likeId)}/dismiss`);
  },
};
