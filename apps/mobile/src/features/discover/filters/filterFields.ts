import { INTENTION_OPTIONS } from '../../../constants/intentionBadge';
import type { IconName } from '../../../design';
import { t, type TranslationKey } from '../../../i18n';
import type { Profile } from '../../../api/profile';
import type { EditorAnchor } from '../../editProfile/editor/anchors';
import { fieldLabel, interestLabel, languageLabel, lookingForLabel, optionLabel } from '../../profileDetails/labels';
import type { ProfileOptions } from '../../profileDetails/types';
import { PREFER_NOT_TO_SAY } from '../../profileDetails/types';
import { defaultHeightUnit } from './heightUnits';
import { isPrefSet } from './model';
import { heightHeading } from './rangeLabels';
import type { FilterDraft, ListKey, PrefKey, RowKey } from './types';

/**
 * What a set row shows on its right ("Never, Sometimes", "170–185 cm", "Verified only"), or null
 * when the preference is open to all.
 */
export function prefSummary(key: PrefKey, draft: FilterDraft, options: ProfileOptions): string | null {
  if (!isPrefSet(draft, key)) return null;
  if (key === 'height') return heightHeading(draft, defaultHeightUnit());
  if (key === 'verified') return t('discover.filters.verifiedValue');
  const choices = listChoices(key, options);
  return draft[key].map(choices.label).join(', ');
}

/** One literal icon per attribute (design spec, section 1). */
const ICONS: Record<RowKey, IconName> = {
  age: 'age',
  distance: 'distance',
  intentions: 'intention',
  lookingFor: 'values',
  familyPlans: 'familyPlans',
  kids: 'kids',
  height: 'height',
  languages: 'languages',
  education: 'education',
  exercise: 'exercise',
  drinking: 'drinking',
  smoking: 'smoking',
  cannabis: 'cannabis',
  starSign: 'starSign',
  interests: 'interests',
  verified: 'verified',
};

export const filterIcon = (key: RowKey): IconName => ICONS[key];

/** The question that heads a preference sheet ("Do they smoke?"). */
export const filterQuestion = (key: RowKey): string =>
  t(`discover.filters.q.${key}` as TranslationKey);

/** The noun that names a row ("Smoking"), also what screen readers say. */
export function filterName(key: RowKey): string {
  switch (key) {
    case 'age':
    case 'distance':
    case 'intentions':
    case 'lookingFor':
    case 'verified':
      return t(`discover.filters.name.${key}` as TranslationKey);
    case 'height':
      return fieldLabel('heightCm');
    case 'familyPlans':
      return fieldLabel('kidsWants');
    case 'education':
      return fieldLabel('educationLevel');
    case 'kids':
      return fieldLabel('kidsHas');
    default:
      return fieldLabel(key);
  }
}

export interface Choices {
  values: readonly string[];
  label: (value: string) => string;
}

/** The values a list preference offers, and how each one is named. */
export function listChoices(key: ListKey, options: ProfileOptions): Choices {
  switch (key) {
    case 'intentions':
      return {
        values: INTENTION_OPTIONS.map((o) => o.value),
        label: (v) => t(`onboarding.intention.${v}.label` as TranslationKey),
      };
    case 'languages':
      return { values: options.languages, label: languageLabel };
    case 'familyPlans':
      return { values: options.enums.kidsWants, label: (v) => optionLabel('kidsWants', v) };
    case 'smoking':
      return { values: options.enums.smoking, label: (v) => optionLabel('smoking', v) };
    case 'education':
      return { values: options.enums.educationLevel, label: (v) => optionLabel('educationLevel', v) };
    case 'exercise':
      return { values: options.enums.exercise, label: (v) => optionLabel('exercise', v) };
    case 'drinking':
      return { values: options.enums.drinking, label: (v) => optionLabel('drinking', v) };
    case 'kids':
      return { values: options.enums.kidsHas, label: (v) => optionLabel('kidsHas', v) };
    case 'starSign':
      return { values: options.enums.starSign, label: (v) => optionLabel('starSign', v) };
    case 'interests':
      return { values: options.interests.map((i) => i.key), label: interestLabel };
    case 'lookingFor':
      return { values: options.lookingFor, label: lookingForLabel };
    case 'cannabis':
      return { values: options.enums.cannabis, label: (v) => optionLabel('cannabis', v) };
  }
}

/** The profile detail key (what `hiddenFields` names) behind each preference. */
const PROFILE_KEY: Partial<Record<PrefKey, string>> = {
  familyPlans: 'kidsWants',
  kids: 'kidsHas',
  height: 'heightCm',
  education: 'educationLevel',
};

/**
 * Fairness rule: a preference is offered only to someone who answered that field on their own
 * profile and shows it (an answer of "Prefer not to say", or a field hidden from other people, is
 * not an answer: the server ignores such filters). Looking for always has an answer (everyone has
 * an intention) and verified only is not a profile field.
 */
export function answeredPrefs(profile: Profile): ReadonlySet<PrefKey> {
  const hidden = hiddenPrefs(profile);
  const answered = new Set<PrefKey>(allAnswered(profile));
  for (const key of hidden) answered.delete(key);
  return answered;
}

/** Preferences the person answered but hides from other people ("Show it on your profile first"). */
export function hiddenPrefs(profile: Profile): ReadonlySet<PrefKey> {
  const hiddenFields = new Set(profile.hiddenFields ?? []);
  const out = new Set<PrefKey>();
  for (const key of allAnswered(profile)) {
    if (hiddenFields.has(PROFILE_KEY[key] ?? key)) out.add(key);
  }
  out.delete('intentions');
  out.delete('verified');
  return out;
}

function allAnswered(profile: Profile): ReadonlySet<PrefKey> {
  const filled = (v: string | null | undefined) => !!v && v !== PREFER_NOT_TO_SAY;
  const answered = new Set<PrefKey>(['intentions', 'verified']);
  if (filled(profile.kidsWants)) answered.add('familyPlans');
  if (filled(profile.kidsHas)) answered.add('kids');
  if (typeof profile.heightCm === 'number') answered.add('height');
  if ((profile.languages?.length ?? 0) > 0) answered.add('languages');
  if (filled(profile.educationLevel)) answered.add('education');
  if (filled(profile.exercise)) answered.add('exercise');
  if (filled(profile.drinking)) answered.add('drinking');
  if (filled(profile.smoking)) answered.add('smoking');
  if (filled(profile.cannabis)) answered.add('cannabis');
  if (filled(profile.starSign)) answered.add('starSign');
  if ((profile.interests?.length ?? 0) > 0) answered.add('interests');
  if ((profile.lookingFor?.length ?? 0) > 0) answered.add('lookingFor');
  return answered;
}

/**
 * Where "Add yours first" lands in the profile editor (the T-204 deep link). A field without its
 * own anchor opens the editor at the nearest row. Every row that needs an answer has its own anchor (T-214); Verified is never locked.
 */
export const EDITOR_ANCHOR: Partial<Record<PrefKey, EditorAnchor>> = {
  intentions: 'intention',
  familyPlans: 'familyPlans',
  kids: 'kids',
  height: 'height',
  languages: 'languages',
  lookingFor: 'lookingFor',
  education: 'education',
  exercise: 'lifestyle',
  drinking: 'drinking',
  smoking: 'smoking',
  cannabis: 'cannabis',
  starSign: 'starSign',
  interests: 'interests',
};
