/**
 * BeSync Profile API Service
 * Profile management endpoints (create, read, update)
 */

import apiClient from './client';

import type {
  ProfileOptions,
  SensitiveField,
  SensitiveFieldState,
} from '../features/profileDetails/types';
import type {
  CreateProfileData,
  Profile,
  PublicProfile,
  UpdateProfileData,
} from './profileTypes';

export type {
  ProfilePromptData,
  CompletenessKey,
  CompletenessItem,
  CompletenessData,
  Profile,
  ProfilePhoto,
  PublicProfile,
  PublicProfilePrompt,
  CreateProfileData,
  UpdateProfileData,
} from './profileTypes';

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

  /** Option keys, lists and limits (T-114). Labels come from i18n, never from the server. */
  getOptions: async (): Promise<ProfileOptions> => {
    const response = await apiClient.get<ProfileOptions>('/profiles/options');
    return response.data;
  },

  /**
   * Stores religion or politics after the explicit art. 9 consent step. `consent` is always the
   * literal `true` (the caller only reaches this after the person agreed), also for PREFER_NOT_TO_SAY.
   */
  putSensitive: async (
    field: SensitiveField,
    value: string,
    visible: boolean,
  ): Promise<SensitiveFieldState> => {
    const response = await apiClient.put<SensitiveFieldState>(`/profiles/me/sensitive/${field}`, {
      consent: true,
      value,
      visible,
    });
    return response.data;
  },

  /** Withdraws consent and erases the value (idempotent, 204). */
  deleteSensitive: async (field: SensitiveField): Promise<void> => {
    await apiClient.delete(`/profiles/me/sensitive/${field}`);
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
