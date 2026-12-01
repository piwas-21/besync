import type { Profile, UpdateProfileData } from '../../../api';
import type { IconName } from '../../../design';
import { t, tp, type TranslationKey } from '../../../i18n';
import type { EditorAnchor } from '../editor/anchors';
import { buildDetailsPatch, formFromProfile, type DetailsForm } from '../../profileDetails/edit/detailsForm';
import { formatHeight } from '../../profileDetails/format';
import { causeLabel, interestLabel, languageLabel, lookingForLabel, optionLabel, valueLabel } from '../../profileDetails/labels';
import type { EnumField, ProfileOptions } from '../../profileDetails/types';
import { formatTextPreview } from './formatFieldValue';

/** The non-sensitive details that are rows of the editor (each saves only its own key). */
export type DetailField =
  | 'interests'
  | 'languages'
  | 'starSign'
  | 'heightCm'
  | 'jobTitle'
  | 'educationLevel'
  | 'homeCity'
  | 'exercise'
  | 'drinking'
  | 'smoking'
  | 'cannabis'
  | 'kidsHas'
  | 'kidsWants'
  | 'lookingFor'
  | 'favoriteInterest'
  | 'values'
  | 'causes';

/** `favorite` is the one choice among the person's own interests (T-206). */
export type DetailKind = 'enum' | 'text' | 'height' | 'list' | 'favorite';
export type ListDetail = 'interests' | 'languages' | 'lookingFor' | 'values' | 'causes';
export type TextDetail = 'jobTitle' | 'homeCity';

interface DetailSpec {
  kind: DetailKind;
  label: TranslationKey;
  /** The literal attribute icon (from `design/icons.ts`) the editor row leads with. */
  icon: IconName;
  /** Where a deep link lands on this row, when one does. */
  anchor?: EditorAnchor;
}

export const DETAIL_SPECS: Readonly<Record<DetailField, DetailSpec>> = {
  interests: { kind: 'list', label: 'editProfile.row.interests', icon: 'interests', anchor: 'interests' },
  languages: { kind: 'list', label: 'editProfile.row.languages', icon: 'languages', anchor: 'languages' },
  starSign: { kind: 'enum', label: 'editProfile.row.starSign', icon: 'starSign', anchor: 'starSign' },
  heightCm: { kind: 'height', label: 'editProfile.row.height', icon: 'height', anchor: 'height' },
  jobTitle: { kind: 'text', label: 'editProfile.row.job', icon: 'work', anchor: 'job' },
  educationLevel: { kind: 'enum', label: 'editProfile.row.education', icon: 'education', anchor: 'education' },
  homeCity: { kind: 'text', label: 'editProfile.row.homeCity', icon: 'location' },
  exercise: { kind: 'enum', label: 'editProfile.row.exercise', icon: 'exercise', anchor: 'lifestyle' },
  drinking: { kind: 'enum', label: 'editProfile.row.drinking', icon: 'drinking', anchor: 'drinking' },
  smoking: { kind: 'enum', label: 'editProfile.row.smoking', icon: 'smoking', anchor: 'smoking' },
  cannabis: { kind: 'enum', label: 'editProfile.row.cannabis', icon: 'cannabis', anchor: 'cannabis' },
  kidsHas: { kind: 'enum', label: 'editProfile.row.kidsHas', icon: 'kids', anchor: 'kids' },
  kidsWants: { kind: 'enum', label: 'editProfile.row.kidsWants', icon: 'familyPlans', anchor: 'familyPlans' },
  lookingFor: { kind: 'list', label: 'editProfile.row.lookingForQualities', icon: 'lookingFor', anchor: 'lookingFor' },
  favoriteInterest: { kind: 'favorite', label: 'editProfile.row.favoriteInterest', icon: 'star' },
  values: { kind: 'list', label: 'editProfile.row.values', icon: 'values' },
  causes: { kind: 'list', label: 'editProfile.row.causes', icon: 'causes' },
};

/**
 * The details a discovery filter can name, so someone else can make them a dealbreaker (T-217).
 * Keep in step with `PREF_KEYS` in `discover/filters/types.ts`: the editor field behind each key.
 */
export const FILTERABLE_DETAIL_FIELDS: readonly DetailField[] = [
  'languages',
  'starSign',
  'heightCm',
  'educationLevel',
  'exercise',
  'drinking',
  'smoking',
  'cannabis',
  'kidsHas',
  'kidsWants',
  'lookingFor',
];

/** The sensitive lifestyle choices that offer "Prefer not to say" (stored, never shown to others). */
export const PREFER_NOT_TO_SAY_FIELDS: readonly DetailField[] = ['drinking', 'smoking', 'cannabis'];

/** The first two names, then "+n" for the rest. */
function previewNames(names: readonly string[]): string {
  const shown = names.slice(0, 2).join(', ');
  return names.length > 2 ? t('editProfile.value.more', { names: shown, count: names.length - 2 }) : shown;
}

const LIST_LABELS: Record<Exclude<ListDetail, 'interests'>, (key: string) => string> = {
  languages: languageLabel,
  lookingFor: lookingForLabel,
  values: valueLabel,
  causes: causeLabel,
};

/** The words a row shows for the saved value, or null (the row then shows a muted "Add"). */
export function formatDetailValue(field: DetailField, profile: Partial<Profile>): string | null {
  switch (DETAIL_SPECS[field].kind) {
    case 'height': {
      const cm = profile.heightCm;
      return typeof cm === 'number' && Number.isFinite(cm) ? formatHeight(cm) : null;
    }
    case 'text':
      return formatTextPreview(profile[field as TextDetail]);
    case 'enum': {
      const value = profile[field as EnumField];
      return value ? optionLabel(field as EnumField, value) : null;
    }
    case 'favorite': {
      // Only meaningful while it is still one of the chosen interests.
      const favorite = profile.favoriteInterest;
      return favorite && (profile.interests ?? []).includes(favorite) ? interestLabel(favorite) : null;
    }
    default: {
      const list = profile[field as ListDetail] ?? [];
      if (list.length === 0) return null;
      if (field === 'interests') return tp('editProfile.value.interests', list.length);
      return previewNames(list.map(LIST_LABELS[field as Exclude<ListDetail, 'interests'>]));
    }
  }
}

type HeightRange = ProfileOptions['limits']['heightCm'];

/**
 * The PATCH for one field, in exactly the shape the old details screen sent for it
 * (`buildDetailsPatch`): the height as a number, `null` to clear a scalar, `[]` to clear a list,
 * trimmed text. Empty when the value equals what is saved.
 */
export function buildFieldPatch(
  profile: Partial<Profile>,
  field: DetailField,
  value: string | readonly string[] | null,
  range: HeightRange,
): UpdateProfileData | null {
  const initial = formFromProfile(profile);
  const next = { ...initial, [field]: value } as DetailsForm;
  const result = buildDetailsPatch(initial, next, range);
  return result.ok ? result.patch : null;
}
