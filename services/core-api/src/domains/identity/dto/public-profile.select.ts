/**
 * Prisma select lists of the public profile view. See public-profile.dto.ts.
 *
 * @module Identity/PublicProfile
 */

import { PUBLIC_DETAILS_SELECT } from './public-profile-details.types';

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
