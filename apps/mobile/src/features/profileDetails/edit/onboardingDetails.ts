import type { UpdateProfileData } from '../../../api/profile';

/** What the optional onboarding steps collected. Empty lists and null mean "skipped". */
export interface OnboardingDetails {
  interests: readonly string[];
  languages: readonly string[];
  kidsWants: string | null;
  kidsHas: string | null;
}

/**
 * The PATCH body for the collected details, or null when there is nothing to send.
 * The first time only the answered keys are sent (a fresh profile has nothing to clear). Once a
 * PATCH went out (`alreadySent`, e.g. the person went back from the selfie step), every key is sent,
 * so a step skipped or emptied afterwards clears what the server got earlier.
 */
export function buildOnboardingPatch(details: OnboardingDetails, alreadySent = false): UpdateProfileData | null {
  if (alreadySent) {
    return {
      interests: [...details.interests],
      languages: [...details.languages],
      kidsWants: details.kidsWants,
      kidsHas: details.kidsHas,
    };
  }
  const patch: UpdateProfileData = {
    ...(details.interests.length > 0 && { interests: [...details.interests] }),
    ...(details.languages.length > 0 && { languages: [...details.languages] }),
    ...(details.kidsWants && { kidsWants: details.kidsWants }),
    ...(details.kidsHas && { kidsHas: details.kidsHas }),
  };
  return Object.keys(patch).length > 0 ? patch : null;
}
