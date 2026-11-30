import type { TranslationKey } from '../i18n';

/** The genders the onboarding stores (and the profile editor offers), in display order. */
export const GENDER_OPTIONS: readonly { value: string; label: TranslationKey }[] = [
  { value: 'man', label: 'onboarding.gender.man' },
  { value: 'woman', label: 'onboarding.gender.woman' },
  { value: 'non-binary', label: 'onboarding.gender.nonBinary' },
  { value: 'prefer-not-to-say', label: 'onboarding.gender.preferNot' },
];
