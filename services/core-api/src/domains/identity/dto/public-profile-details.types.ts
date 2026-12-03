/**
 * Select list and types of the public profile details (T-114). See public-profile-details.ts.
 *
 * @module Identity/PublicProfile
 */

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
  hiddenFields: true,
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
  /** T-219: the detail keys the owner hides. Absent in a mock means nothing is hidden. */
  hiddenFields?: readonly string[] | null;
}
