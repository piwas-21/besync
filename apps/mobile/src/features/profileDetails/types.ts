/**
 * Profile details v1 (T-115): the mobile side of the T-114 contract (docs/tasks/T-114.md).
 * Keys are plain strings on purpose: a newer server may send a key this build does not know,
 * which must render with a fallback label instead of failing a type or a lookup.
 */

/** Single-choice fields whose values come from `enums` in GET /profiles/options. */
export const ENUM_FIELDS = [
  'educationLevel',
  'exercise',
  'drinking',
  'smoking',
  'cannabis',
  'kidsHas',
  'kidsWants',
  'starSign',
] as const;
export type EnumField = (typeof ENUM_FIELDS)[number];

/** Special-category fields (GDPR art. 9): only through the sensitive endpoints, with consent. */
export const SENSITIVE_FIELDS = ['religion', 'politics'] as const;
export type SensitiveField = (typeof SENSITIVE_FIELDS)[number];

/** Stored, never shown to others, whatever the visible flag says. */
export const PREFER_NOT_TO_SAY = 'PREFER_NOT_TO_SAY';

export type ListField = 'interests' | 'lookingFor' | 'languages' | 'values' | 'causes';

export interface InterestOption {
  key: string;
  category: string;
}

/** GET /profiles/options. */
export interface ProfileOptions {
  version: string;
  enums: Record<EnumField | SensitiveField, readonly string[]>;
  interests: readonly InterestOption[];
  lookingFor: readonly string[];
  /** Qualities I value (T-206). */
  values: readonly string[];
  /** Causes I care about (T-206). */
  causes: readonly string[];
  languages: readonly string[];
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

/** `details` on a public profile or discovery card: only keys that are set. */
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

/** 200 body of PUT /profiles/me/sensitive/:field. */
export interface SensitiveFieldState {
  field: SensitiveField;
  value: string;
  visible: boolean;
  consentedAt: string;
}
