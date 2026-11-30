import { GENDER_OPTIONS } from '../../../constants/gender';
import type { DatingMode } from '../../../constants/intentionBadge';
import { t, type TranslationKey } from '../../../i18n';
import { en } from '../../../i18n/dictionary';
import { humanizeKey } from '../../profileDetails/labels';

const hasKey = (key: string): key is TranslationKey => Object.prototype.hasOwnProperty.call(en, key);

/**
 * The words shown in a Gender row: the onboarding label for a known value, a humanized version of
 * anything else (an old free-text value stays visible and selected), null when nothing is stored.
 */
export function formatGender(value: string | null | undefined): string | null {
  const stored = value?.trim();
  if (!stored) return null;
  const known = GENDER_OPTIONS.find((option) => option.value === stored.toLowerCase());
  return known ? t(known.label) : humanizeKey(stored.replace(/-/g, ' '));
}

/** The label of a dating mode, or a humanized fallback for a mode this build does not know. */
export function formatIntention(mode: string | null | undefined): string | null {
  if (!mode) return null;
  const key = `onboarding.intention.${mode}.label`;
  return hasKey(key) ? t(key) : humanizeKey(mode);
}

/** The one-line description of a dating mode ("Ready for your forever person"), or null. */
export function intentionDescription(mode: DatingMode): string {
  return t(`onboarding.intention.${mode}.description` as TranslationKey);
}

/** A single-line preview of free text for a row (line breaks become spaces), null when empty. */
export function formatTextPreview(value: string | null | undefined): string | null {
  const flat = value?.replace(/\s+/g, ' ').trim();
  return flat ? flat : null;
}
