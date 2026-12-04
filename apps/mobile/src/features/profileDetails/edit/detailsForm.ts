import type { Profile, UpdateProfileData } from '../../../api/profile';
import type { EnumField, ListField, ProfileOptions } from '../types';

/** Editable, non-sensitive details. Text and height are strings while typing. */
export interface DetailsForm {
  heightCm: string;
  jobTitle: string;
  homeCity: string;
  educationLevel: string | null;
  exercise: string | null;
  drinking: string | null;
  smoking: string | null;
  cannabis: string | null;
  kidsHas: string | null;
  kidsWants: string | null;
  starSign: string | null;
  languages: readonly string[];
  interests: readonly string[];
  lookingFor: readonly string[];
  favoriteInterest: string | null;
  values: readonly string[];
  causes: readonly string[];
}

export const EMPTY_DETAILS_FORM: DetailsForm = {
  heightCm: '',
  jobTitle: '',
  homeCity: '',
  educationLevel: null,
  exercise: null,
  drinking: null,
  smoking: null,
  cannabis: null,
  kidsHas: null,
  kidsWants: null,
  starSign: null,
  languages: [],
  interests: [],
  lookingFor: [],
  favoriteInterest: null,
  values: [],
  causes: [],
};

type HeightRange = ProfileOptions['limits']['heightCm'];

export type HeightParse = { ok: true; value: number | null } | { ok: false };

/** "" clears (null); otherwise a whole number inside the server range. "1.8", "abc" and out of range are rejected. */
export function parseHeight(text: string, range: HeightRange): HeightParse {
  const trimmed = text.trim();
  if (trimmed === '') return { ok: true, value: null };
  if (!/^\d{1,3}$/.test(trimmed)) return { ok: false };
  const value = Number(trimmed);
  return value >= range.min && value <= range.max ? { ok: true, value } : { ok: false };
}

/** Code points, as the server counts them (a plain `.length` would count an emoji twice). */
export function codePointLength(text: string): number {
  return Array.from(text).length;
}

/** Cuts text to at most `max` code points. */
export function clampCodePoints(text: string, max: number): string {
  return codePointLength(text) <= max ? text : Array.from(text).slice(0, max).join('');
}

/** Adds or removes `key`; adding past `max` changes nothing (callers also disable the extra choices). */
export function toggleWithLimit(list: readonly string[], key: string, max: number): readonly string[] {
  if (list.includes(key)) return list.filter((item) => item !== key);
  return list.length >= max ? list : [...list, key];
}

/** The keys the server's list still knows, in their stored order (it answers 400 for any other). */
export function dropUnknownKeys(list: readonly string[], known: readonly string[]): string[] {
  return list.filter((key) => known.includes(key));
}

/** Form state from the owner's profile (GET /profiles/me). A missing column is empty. */
export function formFromProfile(profile: Partial<Profile>): DetailsForm {
  return {
    heightCm: profile.heightCm == null ? '' : String(profile.heightCm),
    jobTitle: profile.jobTitle ?? '',
    homeCity: profile.homeCity ?? '',
    educationLevel: profile.educationLevel ?? null,
    exercise: profile.exercise ?? null,
    drinking: profile.drinking ?? null,
    smoking: profile.smoking ?? null,
    cannabis: profile.cannabis ?? null,
    kidsHas: profile.kidsHas ?? null,
    kidsWants: profile.kidsWants ?? null,
    starSign: profile.starSign ?? null,
    languages: profile.languages ?? [],
    interests: profile.interests ?? [],
    lookingFor: profile.lookingFor ?? [],
    favoriteInterest: profile.favoriteInterest ?? null,
    values: profile.values ?? [],
    causes: profile.causes ?? [],
  };
}

const TEXT_FIELDS = ['jobTitle', 'homeCity'] as const;
const ENUMS: readonly EnumField[] = [
  'educationLevel',
  'exercise',
  'drinking',
  'smoking',
  'cannabis',
  'kidsHas',
  'kidsWants',
  'starSign',
];
const SCALARS_V2 = ['favoriteInterest'] as const;
const LISTS: readonly ListField[] = ['languages', 'interests', 'lookingFor', 'values', 'causes'];

const sameSet = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((item) => b.includes(item));

export type PatchResult = { ok: true; patch: UpdateProfileData } | { ok: false; heightInvalid: true };

/**
 * Only the keys that changed, in the shape of PATCH /profiles/me: a number for the height, `null`
 * to clear a scalar, `[]` to clear a list. Never contains religion or politics.
 */
export function buildDetailsPatch(initial: DetailsForm, current: DetailsForm, range: HeightRange): PatchResult {
  const before = parseHeight(initial.heightCm, range);
  const after = parseHeight(current.heightCm, range);
  if (!after.ok) return { ok: false, heightInvalid: true };
  const beforeValue = before.ok ? before.value : null;

  const patch: Record<string, unknown> = {
    ...(after.value === beforeValue ? {} : { heightCm: after.value }),
    ...changedTexts(initial, current),
    ...changedScalars([...ENUMS, ...SCALARS_V2], initial, current),
    ...changedLists(initial, current),
  };
  return { ok: true, patch: patch as UpdateProfileData };
}

/** Changed text fields, trimmed; an emptied one is cleared with `null`. */
const changedTexts = (initial: DetailsForm, current: DetailsForm): Record<string, string | null> =>
  Object.fromEntries(
    TEXT_FIELDS.filter((field) => current[field].trim() !== initial[field].trim()).map((field) => {
      const next = current[field].trim();
      return [field, next === '' ? null : next];
    }),
  );

/** Changed single-choice fields, as they are now (`null` clears). */
const changedScalars = (
  fields: readonly (EnumField | (typeof SCALARS_V2)[number])[],
  initial: DetailsForm,
  current: DetailsForm,
): Record<string, string | null> =>
  Object.fromEntries(fields.filter((field) => current[field] !== initial[field]).map((field) => [field, current[field]]));

/** Lists that hold other values (order does not count), as a copy (`[]` clears). */
const changedLists = (initial: DetailsForm, current: DetailsForm): Record<string, string[]> =>
  Object.fromEntries(
    LISTS.filter((field) => !sameSet(current[field], initial[field])).map((field) => [field, [...current[field]]]),
  );
