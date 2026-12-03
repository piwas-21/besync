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
import { toPublicProfileDetails } from './public-profile-details';
import { PUBLIC_PROFILE_SELECT, PUBLIC_PROMPT_SELECT } from './public-profile.select';
import type {
  PublicProfile,
  PublicProfilePhoto,
  PublicProfileSource,
  PublicPromptAnswer,
  PublicPromptRow,
} from './public-profile.types';

export { PUBLIC_PROFILE_SELECT, PUBLIC_PROMPT_SELECT };
export type { PublicProfile, PublicProfilePhoto, PublicPromptAnswer };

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
export function toPublicPromptAnswer(row: PublicPromptRow): PublicPromptAnswer {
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
