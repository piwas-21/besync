/**
 * The onboarding core (T-220): which steps there are, in which order, which section of the progress
 * bar each belongs to, what the person has answered so far (the draft) and when a step counts as done.
 * Pure data and functions, no React, so the order and the gating are testable on their own.
 */

import type { DatingMode } from '../../constants/intentionBadge';
import { parseBirthdate } from './birthdate';

export type SectionKey = 'about' | 'photos' | 'prompts' | 'basics' | 'verify';
export type StepKey =
  | 'about'
  | 'gender'
  | 'intention'
  | 'photos'
  | 'prompts'
  | 'height'
  | 'place'
  | 'location'
  | 'selfie'
  | 'preview';

export interface StepDef {
  key: StepKey;
  section: SectionKey;
  /** A required step cannot be skipped; the others show a quiet "later" link. */
  required: boolean;
}

/** The screens, in order. The last one (the person's own card) is not a question and has no progress. */
export const STEPS: readonly StepDef[] = [
  { key: 'about', section: 'about', required: true },
  { key: 'gender', section: 'about', required: true },
  { key: 'intention', section: 'about', required: true },
  { key: 'photos', section: 'photos', required: true },
  { key: 'prompts', section: 'prompts', required: true },
  { key: 'height', section: 'basics', required: true },
  { key: 'place', section: 'basics', required: true },
  { key: 'location', section: 'basics', required: false },
  { key: 'selfie', section: 'verify', required: false },
  { key: 'preview', section: 'verify', required: false },
];

/** The progress bar's segments, in order. */
export const SECTIONS: readonly SectionKey[] = ['about', 'photos', 'prompts', 'basics', 'verify'];

/** Steps that are questions (everything before the preview). */
export const QUESTION_COUNT = STEPS.length - 1;
export const PREVIEW_INDEX = STEPS.length - 1;

export const MIN_PHOTOS = 3;
export const PROMPT_SLOTS = 3;
export const MIN_ANSWER_LENGTH = 5;
export const MAX_ANSWER_LENGTH = 300;
export const MIN_NAME_LENGTH = 2;
export const MAX_NAME_LENGTH = 30;
export const MIN_CITY_LENGTH = 2;
export const DEFAULT_HEIGHT_CM = 170;

export interface PromptDraft {
  promptId: string;
  /** The question as it was shown, so a resumed draft can show it without loading the catalogue. */
  text: string;
  answer: string;
}

export interface OnboardingDraft {
  displayName: string;
  /** What was typed, kept as text so half a date survives going back. */
  birthDay: string;
  birthMonth: string;
  birthYear: string;
  gender: string;
  datingMode: string;
  /** How many photos the grid showed last (the photos themselves live on the server). */
  photoCount: number;
  prompts: readonly (PromptDraft | null)[];
  heightCm: number | null;
  homeCity: string;
  kidsWants: string | null;
}

export const EMPTY_DRAFT: OnboardingDraft = {
  displayName: '',
  birthDay: '',
  birthMonth: '',
  birthYear: '',
  gender: '',
  datingMode: '',
  photoCount: 0,
  prompts: [null, null, null],
  heightCm: null,
  homeCity: '',
  kidsWants: null,
};

const DATING_MODES: ReadonlySet<string> = new Set([
  'LONG_TERM_PARTNER',
  'LONG_TERM',
  'OPEN_TO_EITHER',
  'SHORT_TERM',
  'CASUAL',
  'FIGURING_OUT',
]);

export const isDatingMode = (value: string): value is DatingMode => DATING_MODES.has(value);

export const isPromptAnswered = (prompt: PromptDraft | null | undefined): prompt is PromptDraft =>
  !!prompt && prompt.answer.trim().length >= MIN_ANSWER_LENGTH;

/** True when the answers the step asks for are in the draft (the gate behind its Continue button). */
export function isStepComplete(key: StepKey, draft: OnboardingDraft): boolean {
  switch (key) {
    case 'about': {
      const name = draft.displayName.trim();
      return (
        name.length >= MIN_NAME_LENGTH &&
        name.length <= MAX_NAME_LENGTH &&
        parseBirthdate(draft.birthDay, draft.birthMonth, draft.birthYear).status === 'ok'
      );
    }
    case 'gender':
      return draft.gender !== '';
    case 'intention':
      return isDatingMode(draft.datingMode);
    case 'photos':
      return draft.photoCount >= MIN_PHOTOS;
    case 'prompts':
      return draft.prompts.length >= PROMPT_SLOTS && draft.prompts.slice(0, PROMPT_SLOTS).every(isPromptAnswered);
    case 'height':
      return draft.heightCm !== null;
    case 'place':
      return draft.homeCity.trim().length >= MIN_CITY_LENGTH && draft.kidsWants !== null;
    default:
      // location, selfie and the preview ask nothing that must be answered.
      return true;
  }
}

/** Index of the first required step that is not done yet, or PREVIEW_INDEX when the core is complete. */
export function firstIncompleteIndex(draft: OnboardingDraft): number {
  const index = STEPS.findIndex((step) => step.required && !isStepComplete(step.key, draft));
  return index === -1 ? PREVIEW_INDEX : index;
}

export interface SectionProgress {
  section: SectionKey;
  /** Steps of this section that are behind or at the current step. */
  done: number;
  total: number;
}

/** What each segment of the progress bar shows when the person is on `stepIndex`. */
export function sectionProgress(stepIndex: number): SectionProgress[] {
  const questions = STEPS.slice(0, QUESTION_COUNT);
  return SECTIONS.map((section) => {
    const indexes = questions.flatMap((step, i) => (step.section === section ? [i] : []));
    const done = indexes.filter((i) => i <= stepIndex).length;
    return { section, done, total: indexes.length };
  });
}
