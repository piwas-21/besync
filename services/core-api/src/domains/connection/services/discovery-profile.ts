/**
 * Discovery profile shape (the Discover card), shared by the feed and the undo of a pass (T-120).
 *
 * One allow-listed select and one mapper, so a restored card is identical to a feed card:
 * coordinates are read for the coarse distance only and are never mapped into the response.
 *
 * @module Connection/Discovery
 */

import { publicDistanceKm } from '../../../common/geo/distance';
import {
  PUBLIC_DETAILS_SELECT,
  toPublicProfileDetails,
  type PublicProfileDetails,
} from '../../identity/dto/public-profile-details';
import {
  isPhotoVerified,
  pickLeadPhoto,
  type LeadPhotoCandidate,
} from '../../identity/services/photo-verification';

export interface DiscoveryProfile {
  id: string;
  displayName: string;
  age: number;
  gender: string | null;
  bio: string | null;
  datingMode: string;
  photos: { id: string; url: string; isPrimary: boolean; order: number }[];
  karmaScore: number;
  badges: string[];
  /** Profile details v1 (T-114): only the keys that are set; `{}` when none. */
  details: PublicProfileDetails;
  /** Whole km, 0 = under 1 km, 100 = 100+ km. Absent when either position is unknown. */
  distanceKm?: number;
}

/** The profile fields the badge rules read (a Prisma profile row with photos and user). */
interface BadgeSource {
  gentlemanBadge: boolean;
  ladyBadge: boolean;
  badges: unknown;
  photos?: readonly LeadPhotoCandidate[];
  user?: {
    photoVerified?: boolean | null;
    photoVerifiedPhotoId?: string | null;
    soulIdVerified?: boolean | null;
  } | null;
}

/** Explicit allow-list: only these columns are loaded for a Discover card. */
export const DISCOVERY_PROFILE_SELECT = {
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
  latitude: true,
  longitude: true,
  ...PUBLIC_DETAILS_SELECT,
  photos: {
    orderBy: { order: 'asc' },
    // id + createdAt: needed to pick the lead photo the badge is bound to
    select: { id: true, url: true, isPrimary: true, order: true, createdAt: true },
  },
  user: {
    select: {
      id: true,
      subscriptionTier: true,
      photoVerified: true,
      photoVerifiedPhotoId: true,
      soulIdVerified: true,
    },
  },
} as const;

export function calculateAge(dateOfBirth: Date): number {
  const today = new Date();
  const birthDate = new Date(dateOfBirth);
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }
  return age;
}

export function extractBadges(profile: BadgeSource): string[] {
  const badges: string[] = [];
  if (profile.gentlemanBadge) badges.push('gentleman');
  if (profile.ladyBadge) badges.push('lady');
  // Selfie-verified (only while the verified photo is still the lead photo)
  // or Soul ID (ZKP) verified
  const leadPhotoId = pickLeadPhoto(profile.photos ?? [])?.id;
  if (isPhotoVerified(profile.user ?? {}, leadPhotoId) || profile.user?.soulIdVerified) {
    badges.push('verified');
  }
  if (Array.isArray(profile.badges)) {
    badges.push(...(profile.badges as string[]));
  }
  return badges;
}

type CardSource = Parameters<typeof toPublicProfileDetails>[0] &
  Parameters<typeof publicDistanceKm>[1] &
  Omit<BadgeSource, 'photos'> & {
    userId: string;
    displayName: string;
    dateOfBirth: Date;
    gender: string | null;
    bio: string | null;
    datingMode: string;
    karmaScore: unknown;
    photos: readonly (LeadPhotoCandidate & {
      url: string;
      isPrimary: boolean;
      order: number;
    })[];
  };

export function toDiscoveryProfile(
  p: CardSource,
  viewerPosition: Parameters<typeof publicDistanceKm>[0]
): DiscoveryProfile {
  const distanceKm = publicDistanceKm(viewerPosition, p);
  return {
    id: p.userId,
    displayName: p.displayName,
    age: calculateAge(p.dateOfBirth),
    gender: p.gender,
    bio: p.bio,
    datingMode: p.datingMode,
    photos: p.photos.map((photo) => ({
      id: photo.id,
      url: photo.url,
      isPrimary: photo.isPrimary,
      order: photo.order,
    })),
    karmaScore: Number(p.karmaScore),
    badges: extractBadges(p),
    details: toPublicProfileDetails(p),
    ...(distanceKm === undefined ? {} : { distanceKm }),
  };
}
