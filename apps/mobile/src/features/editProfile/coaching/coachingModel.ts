import type { Profile } from '../../../api';
import type { IconName } from '../../../design';
import { MAX_PHOTOS } from '../../../api/photos';
import type { TranslationKey } from '../../../i18n';
import { getLocale } from '../../../i18n';
import { MAX_WRITTEN_PROMPTS } from '../../prompts/limits';
import type { EditorAnchor } from '../editor/anchors';

export type CoachCategoryId = 'basics' | 'photos' | 'prompts' | 'more';

/** The fields that count as "Basics" and "More about you", in the order they are suggested. */
export const BASICS_FIELDS = ['bio', 'heightCm', 'jobTitle', 'educationLevel', 'homeCity', 'kidsWants'] as const;
export const MORE_FIELDS = [
  'interests',
  'languages',
  'lookingFor',
  'values',
  'causes',
  'exercise',
  'drinking',
  'smoking',
] as const;

type CoachField = (typeof BASICS_FIELDS)[number] | (typeof MORE_FIELDS)[number];

/** Photos and written prompts the person needs before the first suggestions move on. */
const MIN_PHOTOS = 3;
const MIN_PROMPTS = 2;

export interface CoachCategory {
  id: CoachCategoryId;
  done: number;
  total: number;
}

export interface CoachStep {
  /** Stable id: the key feedback is stored under (`photos`, `prompts` or a field name). */
  id: string;
  category: CoachCategoryId;
  /** Where the editor scrolls when the person taps the step. */
  anchor: EditorAnchor;
  label: TranslationKey;
  /** The one-line reason for the step ("Profiles with a height get more replies"). */
  why: TranslationKey;
  /** The step's literal icon (shown duotone on the card). */
  icon: IconName;
  /** The "{ordinal}" of "Add a 4th photo", when the step has one. */
  ordinal?: string;
}

/** Where each field lives in the editor. */
const FIELD_ANCHOR: Record<CoachField, EditorAnchor> = {
  bio: 'bio',
  heightCm: 'height',
  jobTitle: 'job',
  educationLevel: 'education',
  homeCity: 'vitals',
  kidsWants: 'familyPlans',
  interests: 'interests',
  languages: 'languages',
  lookingFor: 'lookingFor',
  values: 'matters',
  causes: 'matters',
  exercise: 'lifestyle',
  drinking: 'vitals',
  smoking: 'vitals',
};

const STEP_ICON: Record<'photos' | 'prompts' | CoachField, IconName> = {
  photos: 'image',
  prompts: 'chat',
  bio: 'edit',
  heightCm: 'height',
  jobTitle: 'work',
  educationLevel: 'education',
  homeCity: 'location',
  kidsWants: 'familyPlans',
  interests: 'interests',
  languages: 'languages',
  lookingFor: 'lookingFor',
  values: 'values',
  causes: 'causes',
  exercise: 'exercise',
  drinking: 'drinking',
  smoking: 'smoking',
};

const CATEGORY_ANCHOR: Record<CoachCategoryId, EditorAnchor> = {
  basics: 'vitals',
  photos: 'photos',
  prompts: 'prompts',
  more: 'aboutYou',
};

/** 1 → "1st", 4 → "4th" in English; "1e", "4e" in Dutch. */
export function ordinal(n: number): string {
  if (getLocale() === 'nl') return `${n}e`;
  const lastTwo = n % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return `${n}th`;
  const suffix = ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th';
  return `${n}${suffix}`;
}

const isFilled = (profile: Partial<Profile>, field: CoachField): boolean => {
  const value = profile[field];
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'number') return Number.isFinite(value);
  return typeof value === 'string' && value.trim().length > 0;
};

export interface CoachInput {
  profile: Partial<Profile>;
  /** Photos now in the grid; falls back to what the profile lists. */
  photoCount?: number;
}

export interface CoachingModel {
  categories: CoachCategory[];
  /** Concrete next steps, most useful first. Empty when the basics are covered. */
  steps: CoachStep[];
}

const count = (profile: Partial<Profile>, fields: readonly CoachField[]) =>
  fields.filter((field) => isFilled(profile, field)).length;

/**
 * The editor's checklist: four progress categories and the concrete next steps behind them.
 * Pure: the same profile always gives the same list, in the same order.
 */
export function buildCoaching({ profile, photoCount }: CoachInput): CoachingModel {
  const photos = Math.min(MAX_PHOTOS, Math.max(0, photoCount ?? profile.photos?.length ?? 0));
  const prompts = Math.min(MAX_WRITTEN_PROMPTS, (profile.prompts ?? []).length);

  const categories: CoachCategory[] = [
    { id: 'basics', done: count(profile, BASICS_FIELDS), total: BASICS_FIELDS.length },
    { id: 'photos', done: photos, total: MAX_PHOTOS },
    { id: 'prompts', done: prompts, total: MAX_WRITTEN_PROMPTS },
    { id: 'more', done: count(profile, MORE_FIELDS), total: MORE_FIELDS.length },
  ];

  const photoStep = (): CoachStep => ({
    id: 'photos',
    category: 'photos',
    anchor: 'photos',
    label: 'editorV3.coach.step.photos',
    why: 'editorV3.coach.why.photos',
    icon: STEP_ICON.photos,
    ordinal: ordinal(photos + 1),
  });
  const promptStep = (): CoachStep => ({
    id: 'prompts',
    category: 'prompts',
    anchor: 'prompts',
    label: 'editorV3.coach.step.prompts',
    why: 'editorV3.coach.why.prompts',
    icon: STEP_ICON.prompts,
    ordinal: ordinal(prompts + 1),
  });
  const fieldSteps = (fields: readonly CoachField[], category: CoachCategoryId): CoachStep[] =>
    fields
      .filter((field) => !isFilled(profile, field))
      .map((field) => ({
        id: field,
        category,
        anchor: FIELD_ANCHOR[field],
        label: `editorV3.coach.step.${field}` as TranslationKey,
        why: `editorV3.coach.why.${field}` as TranslationKey,
        icon: STEP_ICON[field],
      }));

  const ordered: CoachStep[] = [
    ...(photos < MIN_PHOTOS ? [photoStep()] : []),
    ...(prompts < MIN_PROMPTS ? [promptStep()] : []),
    ...fieldSteps(BASICS_FIELDS, 'basics'),
    ...(photos < MAX_PHOTOS ? [photoStep()] : []),
    ...(prompts < MAX_WRITTEN_PROMPTS ? [promptStep()] : []),
    ...fieldSteps(MORE_FIELDS, 'more'),
  ];
  const seen = new Set<string>();
  const steps = ordered.filter((step) => (seen.has(step.id) ? false : (seen.add(step.id), true)));
  return { categories, steps };
}

/** Where a category card jumps: its first open step, else the start of its section. */
export function categoryAnchor(model: CoachingModel, id: CoachCategoryId): EditorAnchor {
  return model.steps.find((step) => step.category === id)?.anchor ?? CATEGORY_ANCHOR[id];
}

export type CoachVote = 'helpful' | 'not_helpful';
export type CoachFeedback = Readonly<Record<string, CoachVote>>;

/** The step to show: the first one the person has not marked "Not helpful". */
export function pickCoachStep(steps: readonly CoachStep[], feedback: CoachFeedback): CoachStep | null {
  return steps.find((step) => feedback[step.id] !== 'not_helpful') ?? null;
}
