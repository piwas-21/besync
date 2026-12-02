import { GENDER_OPTIONS } from '../../constants/gender';
import { t } from '../../i18n';

const PREFER_NOT_TO_SAY = 'prefer-not-to-say';

/**
 * The gender as a person reads it: "Man", "Non-binary", in the app's language. Null when it is not
 * set or the person chose not to say (nothing to show). A value this build does not know is
 * capitalised, never shown raw in lower case.
 */
export function genderDisplay(gender: string | null | undefined): string | null {
  const value = gender?.trim();
  if (!value) return null;
  const key = value.toLowerCase();
  if (key === PREFER_NOT_TO_SAY) return null;
  const known = GENDER_OPTIONS.find((option) => option.value === key);
  if (known) return t(known.label);
  const spaced = key.replace(/[-_]+/g, ' ');
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}
