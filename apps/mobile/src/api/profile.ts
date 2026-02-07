/**
 * BeSync Profile API Service
 * Profile management endpoints (create, read, update)
 */

import apiClient from './client';

// Types
export interface Profile {
  id: string;
  userId: string;
  displayName: string;
  age: number;
  gender?: string;
  bio?: string;
  latitude?: number;
  longitude?: number;
  datingMode?: 'SOCIAL' | 'DATING' | 'MARRIAGE';
  karmaScore: number;
  photos: ProfilePhoto[];
  createdAt: string;
  updatedAt: string;
}

export interface ProfilePhoto {
  id: string;
  url: string;
  isPrimary: boolean;
}

export interface CreateProfileData {
  displayName: string;
  dateOfBirth: string; // ISO format YYYY-MM-DD
  gender?: string;
  bio?: string;
  latitude?: number;
  longitude?: number;
  datingMode?: 'SOCIAL' | 'DATING' | 'MARRIAGE';
}

export interface UpdateProfileData {
  displayName?: string;
  dateOfBirth?: string;
  gender?: string;
  bio?: string;
  latitude?: number;
  longitude?: number;
  datingMode?: 'SOCIAL' | 'DATING' | 'MARRIAGE';
}

// Profile API Functions
export const profileApi = {
  /**
   * Get current user's profile
   */
  getMyProfile: async (): Promise<Profile> => {
    const response = await apiClient.get<Profile>('/profiles/me');
    return response.data;
  },

  /**
   * Create a new profile for the current user
   */
  createProfile: async (data: CreateProfileData): Promise<Profile> => {
    const response = await apiClient.post<Profile>('/profiles', data);
    return response.data;
  },

  /**
   * Update current user's profile
   */
  updateProfile: async (data: UpdateProfileData): Promise<Profile> => {
    const response = await apiClient.patch<Profile>('/profiles/me', data);
    return response.data;
  },

  /**
   * Get a public profile by ID
   */
  getProfile: async (id: string): Promise<Profile> => {
    const response = await apiClient.get<Profile>(`/profiles/${id}`);
    return response.data;
  },
};

export default profileApi;
