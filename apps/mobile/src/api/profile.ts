/**
 * BeSync Profile API Service
 * Profile management endpoints (create, read, update)
 */

import apiClient from './client';

import { type DatingMode } from '../constants/intentionBadge';
import type {
  ProfileOptions,
  PublicProfileDetails,
  SensitiveField,
  SensitiveFieldState,
} from '../features/profileDetails/types';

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

/** Profile completeness (T-116), computed by the server for your own profile only. */
export type CompletenessKey =
  | 'photos'
  | 'prompts'
  | 'bio'
  | 'familyPlans'
  | 'interests'
  | 'lookingFor'
  | 'languages'
  | 'height'
  | 'job'
  | 'education'
  | 'lifestyle';

export interface CompletenessItem {
  key: CompletenessKey;
  done: boolean;
  weight: number;
  keyField: boolean;
}

export interface CompletenessData {
  score: number;
  items: CompletenessItem[];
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
  // Profile details v1 (T-114): the owner's raw columns. Optional so an older server still parses.
  heightCm?: number | null;
  jobTitle?: string | null;
  homeCity?: string | null;
  educationLevel?: string | null;
  exercise?: string | null;
  drinking?: string | null;
  smoking?: string | null;
  kidsHas?: string | null;
  kidsWants?: string | null;
  starSign?: string | null;
  languages?: string[];
  interests?: string[];
  lookingFor?: string[];
  // Profile data v2 (T-206). `favoriteInterest` is always one of `interests` (the server clears it).
  cannabis?: string | null;
  favoriteInterest?: string | null;
  values?: string[];
  causes?: string[];
  /** Special category (art. 9): only written through {@link profileApi.putSensitive}. */
  religion?: string | null;
  religionVisible?: boolean;
  politics?: string | null;
  politicsVisible?: boolean;
  /** T-219: detail keys hidden from other people. Absent on an older server (nothing hidden). */
  hiddenFields?: string[];
  /** Absent on an older server. */
  completeness?: CompletenessData;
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
  photos: { id?: string; url: string; isPrimary: boolean; order: number }[];
  prompts: PublicProfilePrompt[];
  karmaScore: number;
  /** e.g. 'verified', 'gentleman', 'lady' */
  badges: string[];
  /** Only keys that are set (T-114). Absent on servers that predate T-114. */
  details?: PublicProfileDetails;
  /** Whole km, 0 = under 1 km, 100 = 100+ km; absent when either position is unknown. */
  distanceKm?: number;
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
  /**
   * Details v1: send only the changed keys; `null` clears a scalar, `[]` clears a list.
   * `heightCm` must be a number. Never religion/politics here (the server answers 400).
   */
  heightCm?: number | null;
  jobTitle?: string | null;
  homeCity?: string | null;
  educationLevel?: string | null;
  exercise?: string | null;
  drinking?: string | null;
  smoking?: string | null;
  kidsHas?: string | null;
  kidsWants?: string | null;
  starSign?: string | null;
  languages?: string[];
  interests?: string[];
  lookingFor?: string[];
  /** Profile data v2: `favoriteInterest` must be one of the interests (else 400); `null` clears. */
  cannabis?: string | null;
  favoriteInterest?: string | null;
  values?: string[];
  causes?: string[];
  /** T-219: replaces the whole list of detail keys hidden from other people. */
  hiddenFields?: string[];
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
