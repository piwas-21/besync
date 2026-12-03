/**
 * Types of the profile REST API (own profile, public profile, create/update payloads, completeness).
 * Re-exported by `profile.ts`; import them from there.
 */
import { type DatingMode } from '../constants/intentionBadge';
import type { PublicProfileDetails } from '../features/profileDetails/types';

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
