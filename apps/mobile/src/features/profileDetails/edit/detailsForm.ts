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
  kidsHas: string | null;
  kidsWants: string | null;
  starSign: string | null;
  languages: readonly string[];
  interests: readonly string[];
  lookingFor: readonly string[];
}

export const EMPTY_DETAILS_FORM: DetailsForm = {
  heightCm: '',
  jobTitle: '',
  homeCity: '',
  educationLevel: null,
  exercise: null,
  drinking: null,
  smoking: null,
  kidsHas: null,
  kidsWants: null,
  starSign: null,
  languages: [],
  interests: [],
  lookingFor: [],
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
    kidsHas: profile.kidsHas ?? null,
    kidsWants: profile.kidsWants ?? null,
    starSign: profile.starSign ?? null,
    languages: profile.languages ?? [],
    interests: profile.interests ?? [],
    lookingFor: profile.lookingFor ?? [],
  };
}

const TEXT_FIELDS = ['jobTitle', 'homeCity'] as const;
const ENUMS: readonly EnumField[] = [
  'educationLevel',
  'exercise',
  'drinking',
  'smoking',
  'kidsHas',
  'kidsWants',
  'starSign',
];
const LISTS: readonly ListField[] = ['languages', 'interests', 'lookingFor'];

const sameSet = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((item) => b.includes(item));

export type PatchResult = { ok: true; patch: UpdateProfileData } | { ok: false; heightInvalid: true };

/** How many fields differ from the loaded values (an unparseable height counts as one change). */
export function countDetailsChanges(initial: DetailsForm, current: DetailsForm, range: HeightRange): number {
  const noHeight = { ...initial, heightCm: '' };
  const others = buildDetailsPatch(noHeight, { ...current, heightCm: '' }, range);
  const before = parseHeight(initial.heightCm, range);
  const after = parseHeight(current.heightCm, range);
  const heightChanged = !after.ok || (before.ok ? before.value : null) !== after.value;
  return (others.ok ? Object.keys(others.patch).length : 0) + (heightChanged ? 1 : 0);
}

/**
 * Only the keys that changed, in the shape of PATCH /profiles/me: a number for the height, `null`
 * to clear a scalar, `[]` to clear a list. Never contains religion or politics.
 */
export function buildDetailsPatch(initial: DetailsForm, current: DetailsForm, range: HeightRange): PatchResult {
  const patch: Record<string, unknown> = {};

  const before = parseHeight(initial.heightCm, range);
  const after = parseHeight(current.heightCm, range);
  if (!after.ok) return { ok: false, heightInvalid: true };
  const beforeValue = before.ok ? before.value : null;
  if (after.value !== beforeValue) patch.heightCm = after.value;

  for (const field of TEXT_FIELDS) {
    const next = current[field].trim();
    if (next !== initial[field].trim()) patch[field] = next === '' ? null : next;
  }
  for (const field of ENUMS) {
    if (current[field] !== initial[field]) patch[field] = current[field];
  }
  for (const field of LISTS) {
    if (!sameSet(current[field], initial[field])) patch[field] = [...current[field]];
  }
  return { ok: true, patch: patch as UpdateProfileData };
}
