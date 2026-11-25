/**
 * BeSync Profile API Service
 * Profile management endpoints (create, read, update)
 */

import apiClient from './client';

import { type DatingMode } from '../constants/intentionBadge';

// Types
export interface ProfilePromptData {
  id: string;
  promptId: string;
  answer: string;
  order: number;
  voiceUrl?: string | null;
  voiceDuration?: number | null;
  prompt: { id: string; text: string; category: string };
}

export interface Profile {
  id: string;
  userId: string;
  displayName: string;
  age: number;
  gender?: string;
  bio?: string;
  latitude?: number;
  longitude?: number;
  datingMode?: DatingMode;
  karmaScore: number;
  photos: ProfilePhoto[];
  prompts?: ProfilePromptData[];
  createdAt: string;
  updatedAt: string;
}

export interface ProfilePhoto {
  id: string;
  url: string;
  isPrimary: boolean;
}

/**
 * What other users see of a profile (GET /profiles/:id): no coordinates, profile
 * id or private fields. `id` is the USER id (same as discovery), usable for
 * like / sync-signal / block / report.
 */
export interface PublicProfile {
  id: string;
  displayName: string;
  age: number;
  gender: string | null;
  bio: string | null;
  datingMode: DatingMode;
  photos: { url: string; isPrimary: boolean; order: number }[];
  prompts: PublicProfilePrompt[];
  karmaScore: number;
  /** e.g. 'verified', 'gentleman', 'lady' */
  badges: string[];
}

export interface PublicProfilePrompt {
  id: string;
  answer: string;
  order: number;
  voiceUrl: string | null;
  voiceDuration: number | null;
  prompt: { id: string; text: string; category: string };
}

export interface CreateProfileData {
  displayName: string;
  dateOfBirth: string; // ISO format YYYY-MM-DD
  gender?: string;
  bio?: string;
  latitude?: number;
  longitude?: number;
  datingMode?: DatingMode;
}

export interface UpdateProfileData {
  displayName?: string;
  dateOfBirth?: string;
  gender?: string;
  bio?: string;
  latitude?: number;
  longitude?: number;
  datingMode?: DatingMode;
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
   * Get another user's public profile by profile ID or user ID.
   * 404 when the user is missing, inactive or blocked (either direction).
   */
  getProfile: async (id: string): Promise<PublicProfile> => {
    const response = await apiClient.get<PublicProfile>(`/profiles/${id}`);
    return response.data;
  },

  /**
   * Get presigned upload URL for voice prompt
   */
  getVoiceUploadUrl: async (promptId: string, duration: number) => {
    const response = await apiClient.post<{
      uploadUrl: string;
      voiceUrl: string;
      key: string;
      expiresIn: number;
    }>('/profiles/me/voice-prompt', { promptId, duration });
    return response.data;
  },

  /**
   * Upload voice file to presigned URL
   */
  uploadVoiceFile: async (uploadUrl: string, fileUri: string) => {
    const response = await fetch(fileUri);
    const blob = await response.blob();
    await fetch(uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'audio/mp4' },
      body: blob,
    });
  },

  /**
   * Remove voice from a profile prompt
   */
  removeVoicePrompt: async (promptId: string) => {
    await apiClient.delete(`/profiles/me/voice-prompt/${promptId}`);
  },
};

export default profileApi;
