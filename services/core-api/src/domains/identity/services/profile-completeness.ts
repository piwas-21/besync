/**
 * Profile completeness (T-116): derived on read, never stored.
 *
 * Pure and immutable. Religion, politics and star sign are deliberately not
 * inputs: special-category data is never counted or nudged.
 *
 * @module Identity/Profile
 */

export type CompletenessKey =
  | 'photos'
  | 'prompts'
  | 'bio'
  | 'familyPlans'
  | 'interests'
  | 'lookingFor'
  | 'languages'
  | 'height'
  | 'job'
  | 'education'
  | 'lifestyle';

export interface CompletenessItem {
  key: CompletenessKey;
  done: boolean;
  weight: number;
  keyField: boolean;
}

export interface ProfileCompleteness {
  /** Integer 0..100 */
  score: number;
  /** Always all 11 items, in checklist order */
  items: CompletenessItem[];
}

export interface CompletenessInput {
  bio?: string | null;
  kidsWants?: string | null;
  heightCm?: number | null;
  jobTitle?: string | null;
  educationLevel?: string | null;
  exercise?: string | null;
  drinking?: string | null;
  smoking?: string | null;
  interests?: readonly string[] | null;
  lookingFor?: readonly string[] | null;
  languages?: readonly string[] | null;
  photos?: readonly unknown[] | null;
  prompts?: ReadonlyArray<{ answer?: string | null; voiceUrl?: string | null }> | null;
}

const MIN_PHOTOS = 3;
const MIN_PROMPTS = 2;
const MIN_INTERESTS = 3;

const hasText = (value: string | null | undefined): boolean =>
  typeof value === 'string' && value.trim().length > 0;

const isSet = (value: unknown): boolean => value !== null && value !== undefined;

const count = (list: readonly unknown[] | null | undefined): number =>
  Array.isArray(list) ? list.length : 0;

export function computeProfileCompleteness(input: CompletenessInput): ProfileCompleteness {
  const answeredPrompts = (input.prompts ?? []).filter(
    (p) => hasText(p.answer) || hasText(p.voiceUrl)
  ).length;

  const items: CompletenessItem[] = [
    { key: 'photos', done: count(input.photos) >= MIN_PHOTOS, weight: 20, keyField: false },
    { key: 'prompts', done: answeredPrompts >= MIN_PROMPTS, weight: 15, keyField: false },
    { key: 'bio', done: hasText(input.bio), weight: 10, keyField: false },
    { key: 'familyPlans', done: isSet(input.kidsWants), weight: 10, keyField: true },
    { key: 'interests', done: count(input.interests) >= MIN_INTERESTS, weight: 10, keyField: true },
    { key: 'lookingFor', done: count(input.lookingFor) >= 1, weight: 5, keyField: true },
    { key: 'languages', done: count(input.languages) >= 1, weight: 5, keyField: true },
    { key: 'height', done: isSet(input.heightCm), weight: 5, keyField: false },
    { key: 'job', done: hasText(input.jobTitle), weight: 5, keyField: false },
    { key: 'education', done: isSet(input.educationLevel), weight: 5, keyField: false },
    {
      key: 'lifestyle',
      done: isSet(input.exercise) && isSet(input.drinking) && isSet(input.smoking),
      weight: 10,
      keyField: false,
    },
  ];

  const score = items.reduce((sum, item) => (item.done ? sum + item.weight : sum), 0);
  return { score, items };
}
