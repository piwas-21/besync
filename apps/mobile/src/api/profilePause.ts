/**
 * BeSync profile pause API (backend: core-api identity, T-075).
 * "Hide me from new people": free, separate from the Premium pause in ./subscription.
 */

import apiClient from './client';

export interface ProfilePauseState {
  paused: boolean;
  /** ISO time the pause started; null while the profile is visible. */
  pausedAt: string | null;
}

export const profilePauseApi = {
  get: async (): Promise<ProfilePauseState> => {
    const response = await apiClient.get<ProfilePauseState>('/profile/pause');
    return response.data;
  },
  set: async (paused: boolean): Promise<ProfilePauseState> => {
    const response = await apiClient.put<ProfilePauseState>('/profile/pause', { paused });
    return response.data;
  },
};
