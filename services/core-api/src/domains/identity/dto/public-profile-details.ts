/**
 * Public view of the profile details v1 (T-114): what OTHER users may see in `details` of a
 * public profile (GET /profiles/:id) and of a discovery card.
 *
 * Allow-list: only keys that are set appear, empty lists and empty text are omitted, so an unset
 * detail is an absent key (never null). `religion` / `politics` additionally need the owner's
 * `visible` flag and are never shown when the value is PREFER_NOT_TO_SAY. Location columns are
 * not part of {@link PUBLIC_DETAILS_SELECT}: the public shape can never carry coordinates.
 *
 * @module Identity/PublicProfile
 */

import { PREFER_NOT_TO_SAY } from '../constants/profile-options';

/** Profile columns the public details need (and nothing else). Spread into the public selects. */
export const PUBLIC_DETAILS_SELECT = {
  heightCm: true,
  jobTitle: true,
  homeCity: true,
  educationLevel: true,
  exercise: true,
  drinking: true,
  smoking: true,
  cannabis: true,
  kidsHas: true,
  kidsWants: true,
  languages: true,
  interests: true,
  lookingFor: true,
  favoriteInterest: true,
  values: true,
  causes: true,
  religion: true,
  religionVisible: true,
  politics: true,
  politicsVisible: true,
  starSign: true,
} as const;

export interface PublicProfileDetails {
  heightCm?: number;
  jobTitle?: string;
  homeCity?: string;
  educationLevel?: string;
  exercise?: string;
  drinking?: string;
  smoking?: string;
  cannabis?: string;
  kidsHas?: string;
  kidsWants?: string;
  languages?: string[];
  interests?: string[];
  lookingFor?: string[];
  favoriteInterest?: string;
  values?: string[];
  causes?: string[];
  religion?: string;
  politics?: string;
  starSign?: string;
}

/** The stored columns {@link PUBLIC_DETAILS_SELECT} loads (every one may be missing in a mock). */
export interface ProfileDetailsSource {
  heightCm?: number | null;
  jobTitle?: string | null;
  homeCity?: string | null;
  educationLevel?: string | null;
  exercise?: string | null;
  drinking?: string | null;
  smoking?: string | null;
  cannabis?: string | null;
  kidsHas?: string | null;
  kidsWants?: string | null;
  languages?: readonly string[] | null;
  interests?: readonly string[] | null;
  lookingFor?: readonly string[] | null;
  favoriteInterest?: string | null;
  values?: readonly string[] | null;
  causes?: readonly string[] | null;
  religion?: string | null;
  religionVisible?: boolean | null;
  politics?: string | null;
  politicsVisible?: boolean | null;
  starSign?: string | null;
}

const SCALAR_KEYS = [
  'educationLevel',
  'exercise',
  'drinking',
  'smoking',
  'cannabis',
  'kidsHas',
  'kidsWants',
  'starSign',
] as const;
const TEXT_KEYS = ['jobTitle', 'homeCity'] as const;
const LIST_KEYS = ['languages', 'interests', 'lookingFor', 'values', 'causes'] as const;

function sharedSensitive(value: string | null | undefined, visible: boolean | null | undefined) {
  return visible === true && value && value !== PREFER_NOT_TO_SAY ? value : undefined;
}

/** Build the public `details` object from a row loaded with {@link PUBLIC_DETAILS_SELECT}. */
export function toPublicProfileDetails(source: ProfileDetailsSource): PublicProfileDetails {
  const details: PublicProfileDetails = {};

  if (typeof source.heightCm === 'number') details.heightCm = source.heightCm;
  for (const key of TEXT_KEYS) {
    const value = source[key];
    if (typeof value === 'string' && value.length > 0) details[key] = value;
  }
  for (const key of SCALAR_KEYS) {
    const value = source[key];
    if (value) details[key] = value;
  }
  for (const key of LIST_KEYS) {
    const value = source[key];
    if (Array.isArray(value) && value.length > 0) details[key] = [...value];
  }

  // Only meaningful while it is still one of the shown interests.
  if (source.favoriteInterest && source.interests?.includes(source.favoriteInterest)) {
    details.favoriteInterest = source.favoriteInterest;
  }

  const religion = sharedSensitive(source.religion, source.religionVisible);
  if (religion) details.religion = religion;
  const politics = sharedSensitive(source.politics, source.politicsVisible);
  if (politics) details.politics = politics;

  return details;
}
