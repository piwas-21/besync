/**
 * Body of GET /profiles/options: keys only (labels, emoji and translations live in the mobile i18n).
 * Built once from the constants; every list is copied so a caller can never mutate the originals.
 *
 * @module Identity/ProfileOptions
 */

import {
  CANNABIS_HABITS,
  CAUSE_KEYS,
  DRINKING_HABITS,
  EDUCATION_LEVELS,
  EXERCISE_HABITS,
  INTERESTS,
  KIDS_PLANS,
  KIDS_STATUSES,
  LANGUAGE_CODES,
  LOOKING_FOR_KEYS,
  POLITICAL_VIEWS,
  PROFILE_LIMITS,
  PROFILE_OPTIONS_VERSION,
  RELIGIONS,
  SMOKING_HABITS,
  STAR_SIGNS,
  VALUES_KEYS,
  type InterestOption,
} from './profile-options';

export interface ProfileOptionsResponse {
  version: string;
  enums: {
    educationLevel: string[];
    exercise: string[];
    drinking: string[];
    smoking: string[];
    cannabis: string[];
    kidsHas: string[];
    kidsWants: string[];
    religion: string[];
    politics: string[];
    starSign: string[];
  };
  interests: InterestOption[];
  lookingFor: string[];
  values: string[];
  causes: string[];
  languages: string[];
  limits: {
    interests: number;
    lookingFor: number;
    values: number;
    causes: number;
    languages: number;
    heightCm: { min: number; max: number };
    jobTitle: number;
    homeCity: number;
  };
}

export function buildProfileOptions(): ProfileOptionsResponse {
  return {
    version: PROFILE_OPTIONS_VERSION,
    enums: {
      educationLevel: [...EDUCATION_LEVELS],
      exercise: [...EXERCISE_HABITS],
      drinking: [...DRINKING_HABITS],
      smoking: [...SMOKING_HABITS],
      cannabis: [...CANNABIS_HABITS],
      kidsHas: [...KIDS_STATUSES],
      kidsWants: [...KIDS_PLANS],
      religion: [...RELIGIONS],
      politics: [...POLITICAL_VIEWS],
      starSign: [...STAR_SIGNS],
    },
    interests: INTERESTS.map((interest) => ({ ...interest })),
    lookingFor: [...LOOKING_FOR_KEYS],
    values: [...VALUES_KEYS],
    causes: [...CAUSE_KEYS],
    languages: [...LANGUAGE_CODES],
    limits: {
      interests: PROFILE_LIMITS.interests,
      lookingFor: PROFILE_LIMITS.lookingFor,
      values: PROFILE_LIMITS.values,
      causes: PROFILE_LIMITS.causes,
      languages: PROFILE_LIMITS.languages,
      heightCm: { ...PROFILE_LIMITS.heightCm },
      jobTitle: PROFILE_LIMITS.jobTitle,
      homeCity: PROFILE_LIMITS.homeCity,
    },
  };
}
