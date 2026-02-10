/**
 * Discovery API Client
 *
 * Mobile API client for the discovery feed.
 * Maps to backend: GET /discovery/feed, POST /discovery/like, POST /discovery/pass
 */

import apiClient from './client';

export interface DiscoveryPhoto {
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
  distance?: number;
  prompts?: {
    id: string;
    answer: string;
    voiceUrl?: string | null;
    voiceDuration?: number | null;
    prompt: { text: string };
  }[];
}

export interface DiscoveryFeedResponse {
  profiles: DiscoveryProfile[];
  remainingPicks: number;
  dailyLimit: number;
}

export interface LikeResponse {
  success: boolean;
  isMatch: boolean;
  matchId?: string;
}

export const discoveryApi = {
  /**
   * Get the discovery feed (card stack)
   */
  getFeed: async (): Promise<DiscoveryFeedResponse> => {
    const response = await apiClient.get<DiscoveryFeedResponse>('/discovery/feed');
    return response.data;
  },

  /**
   * Like a profile
   */
  like: async (toUserId: string): Promise<LikeResponse> => {
    const response = await apiClient.post<LikeResponse>('/discovery/like', { toUserId });
    return response.data;
  },

  /**
   * Pass on a profile
   */
  pass: async (toUserId: string): Promise<{ success: boolean }> => {
    const response = await apiClient.post<{ success: boolean }>('/discovery/pass', { toUserId });
    return response.data;
  },
};

export default discoveryApi;
