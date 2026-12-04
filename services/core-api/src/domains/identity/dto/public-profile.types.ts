/**
 * Types of the public profile view. See public-profile.dto.ts.
 *
 * @module Identity/PublicProfile
 */

import type { ProfileDetailsSource, PublicProfileDetails } from './public-profile-details.types';

export interface PublicProfilePhoto {
  /** Photo id: the target of a photo like (POST /discovery/like targetType photo). */
  id: string;
  url: string;
  isPrimary: boolean;
  order: number;
}

export interface PublicPromptAnswer {
  id: string;
  answer: string;
  order: number;
  voiceUrl: string | null;
  voiceDuration: number | null;
  prompt: { id: string; text: string; category: string };
}

export interface PublicProfile {
  /** The user id (same as discovery). */
  id: string;
  displayName: string;
  age: number;
  gender: string | null;
  bio: string | null;
  datingMode: string;
  photos: PublicProfilePhoto[];
  prompts: PublicPromptAnswer[];
  karmaScore: number;
  badges: string[];
  /** Profile details v1 (T-114): only the keys that are set; `{}` when none. */
  details: PublicProfileDetails;
  /** Whole km, 0 = under 1 km, 100 = 100+ km. Absent when either position is unknown. */
  distanceKm?: number;
}

/** Prompt answer row accepted by the public prompt mapper (extra columns are ignored). */
export interface PublicPromptRow {
  id: string;
  answer: string;
  order: number;
  voiceUrl?: string | null;
  voiceDuration?: number | null;
  prompt: { id: string; text: string; category: string };
}

export interface PublicProfileSource extends ProfileDetailsSource {
  userId: string;
  displayName: string;
  dateOfBirth: Date;
  gender: string | null;
  bio: string | null;
  datingMode: string;
  karmaScore: unknown;
  gentlemanBadge: boolean;
  ladyBadge: boolean;
  badges: unknown;
  photos: {
    id: string;
    url: string;
    isPrimary: boolean;
    order: number;
    createdAt?: Date;
  }[];
  prompts: PublicPromptRow[];
  user: {
    photoVerified?: boolean | null;
    photoVerifiedPhotoId?: string | null;
    soulIdVerified?: boolean | null;
  } | null;
}
