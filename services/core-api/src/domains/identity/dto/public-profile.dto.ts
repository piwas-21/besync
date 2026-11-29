/**
 * Public Profile DTOs
 *
 * What OTHER users may see of a profile (GET /profiles/:id, GET /profiles/:id/prompts).
 * Mirrors the discovery profile shape: `id` is the user id (the id every other
 * endpoint - likes, signals, blocks, reports - keys on).
 *
 * Never exposed here: coordinates or any location (only the coarse `distanceKm`), date of birth (age only),
 * routine patterns/hash, voice signature, voice-note/live-photo URLs, Spotify/music
 * DNA, ghosting flags, internal profile id, timestamps, account/verification
 * internals (only the derived `verified` badge).
 *
 * The mappers are allow-lists: a new column on Profile or ProfilePrompt stays private
 * until it is added here on purpose.
 *
 * @module Identity/PublicProfile
 */

import { isPhotoVerified, pickLeadPhoto } from '../services/photo-verification';
import {
  PUBLIC_DETAILS_SELECT,
  toPublicProfileDetails,
  type ProfileDetailsSource,
  type PublicProfileDetails,
} from './public-profile-details';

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

/** Profile columns a public view needs (and nothing else). */
export const PUBLIC_PROFILE_SELECT = {
  id: true,
  userId: true,
  displayName: true,
  dateOfBirth: true,
  gender: true,
  bio: true,
  datingMode: true,
  karmaScore: true,
  gentlemanBadge: true,
  ladyBadge: true,
  badges: true,
  ...PUBLIC_DETAILS_SELECT,
  photos: {
    orderBy: { order: 'asc' as const },
    // id + createdAt: needed to pick the lead photo the verified badge is bound to
    select: { id: true, url: true, isPrimary: true, order: true, createdAt: true },
  },
  prompts: {
    orderBy: { order: 'asc' as const },
    select: {
      id: true,
      answer: true,
      order: true,
      voiceUrl: true,
      voiceDuration: true,
      prompt: { select: { id: true, text: true, category: true } },
    },
  },
  user: {
    select: {
      accountStatus: true,
      deletedAt: true,
      profilePausedAt: true,
      photoVerified: true,
      photoVerifiedPhotoId: true,
      soulIdVerified: true,
    },
  },
} as const;

/** Prompt answer columns a public view needs (and nothing else). */
export const PUBLIC_PROMPT_SELECT = {
  id: true,
  answer: true,
  order: true,
  voiceUrl: true,
  voiceDuration: true,
  prompt: { select: { id: true, text: true, category: true } },
} as const;

export function calculateAge(dateOfBirth: Date, now: Date = new Date()): number {
  const birth = new Date(dateOfBirth);
  let age = now.getFullYear() - birth.getFullYear();
  const monthDiff = now.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < birth.getDate())) {
    age--;
  }
  return age;
}

/** Allow-list copy of a prompt answer row (drops profileId, promptId, timestamps...). */
export function toPublicPromptAnswer(row: {
  id: string;
  answer: string;
  order: number;
  voiceUrl?: string | null;
  voiceDuration?: number | null;
  prompt: { id: string; text: string; category: string };
}): PublicPromptAnswer {
  return {
    id: row.id,
    answer: row.answer,
    order: row.order,
    voiceUrl: row.voiceUrl ?? null,
    voiceDuration: row.voiceDuration ?? null,
    prompt: {
      id: row.prompt.id,
      text: row.prompt.text,
      category: row.prompt.category,
    },
  };
}

interface PublicProfileSource extends ProfileDetailsSource {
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
  prompts: Parameters<typeof toPublicPromptAnswer>[0][];
  user: {
    photoVerified?: boolean | null;
    photoVerifiedPhotoId?: string | null;
    soulIdVerified?: boolean | null;
  } | null;
}

/** Same badge rules as discovery: gentleman/lady, verified (selfie on lead photo or Soul ID), earned badges. */
function extractBadges(profile: PublicProfileSource): string[] {
  const badges: string[] = [];
  if (profile.gentlemanBadge) badges.push('gentleman');
  if (profile.ladyBadge) badges.push('lady');

  const leadPhotoId = pickLeadPhoto(profile.photos)?.id;
  if (isPhotoVerified(profile.user ?? {}, leadPhotoId) || profile.user?.soulIdVerified) {
    badges.push('verified');
  }

  if (Array.isArray(profile.badges)) {
    badges.push(...profile.badges.filter((b): b is string => typeof b === 'string'));
  }
  return badges;
}

/** Build the public view of a profile loaded with {@link PUBLIC_PROFILE_SELECT}. */
export function toPublicProfileView(
  profile: PublicProfileSource,
  now: Date = new Date(),
  distanceKm?: number
): PublicProfile {
  return {
    id: profile.userId,
    displayName: profile.displayName,
    age: calculateAge(profile.dateOfBirth, now),
    gender: profile.gender ?? null,
    bio: profile.bio ?? null,
    datingMode: profile.datingMode,
    photos: profile.photos.map((photo) => ({
      id: photo.id,
      url: photo.url,
      isPrimary: photo.isPrimary,
      order: photo.order,
    })),
    prompts: profile.prompts.map(toPublicPromptAnswer),
    karmaScore: Number(profile.karmaScore),
    badges: extractBadges(profile),
    details: toPublicProfileDetails(profile),
    ...(distanceKm === undefined ? {} : { distanceKm }),
  };
}
