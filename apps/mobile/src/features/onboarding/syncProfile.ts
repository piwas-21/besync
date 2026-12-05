/**
 * The server writes of onboarding. Photos are attached to a profile, so the profile is created (or
 * brought up to date) from the draft before the first upload and again when the photos step is done:
 * a person who went back and changed an answer never leaves the server behind. Everything here is an
 * upsert, so resuming after a kill repeats it safely.
 */

import { profileApi, type CreateProfileData } from '../../api/profile';
import { promptsApi } from '../../api/prompts';
import { inSequence } from '../../utils/inSequence';
import { isDatingMode, isPromptAnswered, type OnboardingDraft } from './model';
import { parseBirthdate } from './birthdate';

/** The create / update body of the first four questions. */
export function profileFields(draft: OnboardingDraft): CreateProfileData {
  const birth = parseBirthdate(draft.birthDay, draft.birthMonth, draft.birthYear);
  if (birth.status !== 'ok') throw new Error('Onboarding draft has no valid birthday.');
  return {
    displayName: draft.displayName.trim(),
    dateOfBirth: birth.iso,
    ...(draft.gender && { gender: draft.gender }),
    ...(isDatingMode(draft.datingMode) && { datingMode: draft.datingMode }),
  };
}

/** Creates the profile, or updates the existing one (404 on read means there is none yet). */
export async function ensureProfile(draft: OnboardingDraft): Promise<void> {
  const fields = profileFields(draft);
  try {
    await profileApi.getMyProfile();
  } catch (error: unknown) {
    const status = (error as { response?: { status?: number } })?.response?.status;
    if (status !== 404) throw error;
    await profileApi.createProfile(fields);
    return;
  }
  await profileApi.updateProfile(fields);
}

/**
 * Positions on the server whose question the draft now keeps at another position (the person went
 * back and swapped two prompts). The server allows a question at one position only, so these are
 * freed first. Unreadable stored prompts mean nothing to free: the saves below still run.
 */
async function positionsToFree(draft: OnboardingDraft): Promise<number[]> {
  const stored = await promptsApi.getMyPrompts().catch(() => []);
  return stored
    .filter((row) => {
      const at = draft.prompts.findIndex((p) => p?.promptId === row.promptId);
      return at !== -1 && at !== row.order;
    })
    .map((row) => row.order);
}

/** The three answers, one after another (the server keeps one answer per position). */
export async function savePrompts(draft: OnboardingDraft): Promise<void> {
  const occupied = await positionsToFree(draft);
  await inSequence(occupied, (order) => promptsApi.removePromptAnswer(order));
  await inSequence([...draft.prompts.entries()], async ([order, prompt]) => {
    if (!isPromptAnswered(prompt)) return;
    await promptsApi.savePromptAnswer({ promptId: prompt.promptId, answer: prompt.answer.trim(), order });
  });
}

/** Height, home city and family plans. */
export async function saveBasics(draft: OnboardingDraft): Promise<void> {
  await profileApi.updateProfile({
    ...(draft.heightCm !== null && { heightCm: draft.heightCm }),
    ...(draft.homeCity.trim() && { homeCity: draft.homeCity.trim() }),
    ...(draft.kidsWants && { kidsWants: draft.kidsWants }),
  });
}
