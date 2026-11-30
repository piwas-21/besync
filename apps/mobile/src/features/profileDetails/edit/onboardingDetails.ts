import type { UpdateProfileData } from '../../../api/profile';

/** What the optional onboarding steps collected. Empty lists and null mean "skipped". */
export interface OnboardingDetails {
  interests: readonly string[];
  languages: readonly string[];
  kidsWants: string | null;
  kidsHas: string | null;
}

/** The PATCH body for the collected details, or null when everything was skipped (nothing to send). */
export function buildOnboardingPatch(details: OnboardingDetails): UpdateProfileData | null {
  const patch: UpdateProfileData = {
    ...(details.interests.length > 0 && { interests: [...details.interests] }),
    ...(details.languages.length > 0 && { languages: [...details.languages] }),
    ...(details.kidsWants && { kidsWants: details.kidsWants }),
    ...(details.kidsHas && { kidsHas: details.kidsHas }),
  };
  return Object.keys(patch).length > 0 ? patch : null;
}
