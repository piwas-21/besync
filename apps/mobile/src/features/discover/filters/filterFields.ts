import { INTENTION_OPTIONS } from '../../../constants/intentionBadge';
import type { IconName } from '../../../design';
import { t, type TranslationKey } from '../../../i18n';
import {
  fieldLabel,
  interestLabel,
  languageLabel,
  lookingForLabel,
  optionLabel,
} from '../../profileDetails/labels';
import type { ProfileOptions } from '../../profileDetails/types';
import type { FlexibleKey, ListKey } from './types';

/** The filters behind "Add this filter": everything except age, distance and intentions (Basic). */
export const ADVANCED_KEYS = [
  'height',
  'languages',
  'familyPlans',
  'smoking',
  'interests',
  'education',
  'exercise',
  'drinking',
  'kids',
  'lookingFor',
  'starSign',
] as const satisfies readonly FlexibleKey[];
export type AdvancedKey = (typeof ADVANCED_KEYS)[number];

const ICONS: Record<FlexibleKey, IconName> = {
  age: 'age',
  distance: 'distance',
  height: 'height',
  intentions: 'intention',
  languages: 'languages',
  familyPlans: 'familyPlans',
  smoking: 'smoking',
  interests: 'interests',
  education: 'education',
  exercise: 'exercise',
  drinking: 'drinking',
  kids: 'kids',
  lookingFor: 'lookingFor',
  starSign: 'starSign',
};

export const filterIcon = (key: FlexibleKey): IconName => ICONS[key];

/** The question that heads a filter ("How old are they?"). */
export const filterQuestion = (key: FlexibleKey): string =>
  t(`discover.filters.q.${key}` as TranslationKey);

/** The short name of a filter, for the "Add this filter" row and screen readers. */
export function filterName(key: FlexibleKey): string {
  switch (key) {
    case 'age':
      return t('discover.filters.name.age');
    case 'distance':
      return t('discover.filters.name.distance');
    case 'height':
      return fieldLabel('heightCm');
    case 'intentions':
      return t('discover.filters.name.intentions');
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

/** The values a list filter offers, and how each one is named. */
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
    case 'interests':
      return { values: options.interests.map((i) => i.key), label: interestLabel };
    case 'education':
      return { values: options.enums.educationLevel, label: (v) => optionLabel('educationLevel', v) };
    case 'exercise':
      return { values: options.enums.exercise, label: (v) => optionLabel('exercise', v) };
    case 'drinking':
      return { values: options.enums.drinking, label: (v) => optionLabel('drinking', v) };
    case 'kids':
      return { values: options.enums.kidsHas, label: (v) => optionLabel('kidsHas', v) };
    case 'lookingFor':
      return { values: options.lookingFor, label: lookingForLabel };
    case 'starSign':
      return { values: options.enums.starSign, label: (v) => optionLabel('starSign', v) };
  }
}
