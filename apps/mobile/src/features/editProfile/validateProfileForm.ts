import { t } from '../../i18n';

export const BIO_MAX_LENGTH = 500;
export const DISPLAY_NAME_MIN = 2;
export const DISPLAY_NAME_MAX = 100;

export type ProfileFormErrors = Readonly<Record<string, string>>;

interface ProfileFormValues {
  displayName: string;
  dateOfBirth: string;
  bio: string;
  isEditMode: boolean;
}

const DATE_FORMAT = /^\d{4}-\d{2}-\d{2}$/;

/** The date-of-birth message, or null when the value is a valid date of someone aged 18 or over. */
function dateOfBirthError(value: string, today: Date): string | null {
  if (!value) return t('editProfile.error.dobRequired');
  if (!DATE_FORMAT.test(value)) return t('editProfile.error.dobFormat');

  const birth = new Date(value);
  let age = today.getFullYear() - birth.getFullYear();
  const monthDiff = today.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
    age--;
  }
  // An unreadable date wins over the age message (as before: its check ran last).
  if (Number.isNaN(birth.getTime())) return t('editProfile.error.dobInvalid');
  if (age < 18) return t('editProfile.error.dobUnderage');
  return null;
}

/** The display-name message, or null when the name is fine. */
export function validateDisplayName(displayName: string): string | null {
  const name = displayName.trim();
  if (name.length > DISPLAY_NAME_MAX) return t('editProfile.error.nameMax', { max: DISPLAY_NAME_MAX });
  if (!name || name.length < DISPLAY_NAME_MIN) return t('editProfile.error.nameMin', { min: DISPLAY_NAME_MIN });
  return null;
}

/** The bio message, or null when the bio fits. */
export function validateBio(bio: string): string | null {
  return bio.length > BIO_MAX_LENGTH ? t('editProfile.error.bioMax', { max: BIO_MAX_LENGTH }) : null;
}

/** Field messages for the profile form (empty object = valid). Date of birth only counts when creating. */
export function validateProfileForm(values: ProfileFormValues, today: Date = new Date()): ProfileFormErrors {
  const { displayName, dateOfBirth, bio, isEditMode } = values;
  const errors: Record<string, string> = {};

  const nameMessage = validateDisplayName(displayName);
  if (nameMessage) errors.displayName = nameMessage;

  if (!isEditMode) {
    const dobMessage = dateOfBirthError(dateOfBirth.trim(), today);
    if (dobMessage) errors.dateOfBirth = dobMessage;
  }

  const bioMessage = validateBio(bio);
  if (bioMessage) errors.bio = bioMessage;
  return errors;
}
