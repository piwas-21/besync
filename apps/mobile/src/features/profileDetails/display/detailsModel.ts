import type { IconName } from '../../../design';
import { t, type TranslationKey } from '../../../i18n';
import { formatDistance, formatHeight } from '../format';
import { interestEmoji, interestLabel, languageLabel, lookingForLabel, optionLabel } from '../labels';
import { PREFER_NOT_TO_SAY, type EnumField, type PublicProfileDetails, type SensitiveField } from '../types';

export interface DetailChip {
  key: string;
  label: string;
  icon: IconName | null;
}

export interface InterestChip {
  key: string;
  label: string;
  /** Decorative: never part of an accessibility label. */
  emoji: string | null;
}

export interface DetailsView {
  /** "Lives in Utrecht", "12 km away": the lines under the hero. */
  location: DetailChip[];
  aboutMe: DetailChip[];
  lookingFor: string[];
  interests: InterestChip[];
  languages: string[];
}

const clean = (value: string | undefined): string | null => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

const uniqueClean = (values: readonly string[] | undefined): string[] => {
  const cleaned = (values ?? []).map((v) => v.trim()).filter((v) => v.length > 0);
  return cleaned.filter((v, i) => cleaned.indexOf(v) === i);
};

type EnumChipSpec = readonly [EnumField | SensitiveField, IconName | null, boolean];

/** Single-choice fields in display order: [field, icon, prefix the label with the field name]. */
const ENUM_CHIPS: readonly EnumChipSpec[] = [
  ['educationLevel', 'book-open', false],
  ['exercise', 'activity', false],
  ['drinking', 'coffee', false],
  ['smoking', null, false],
  ['kidsHas', 'users', false],
  ['kidsWants', 'heart', false],
  ['starSign', 'star', false],
  ['religion', null, true],
  ['politics', null, true],
];

function enumChip(details: PublicProfileDetails, [field, icon, prefix]: EnumChipSpec): DetailChip[] {
  const value = clean(details[field]);
  if (!value || value === PREFER_NOT_TO_SAY) return [];
  const text = optionLabel(field, value);
  const fieldName = t(`profileOptions.field.${field}` as TranslationKey);
  const label = prefix ? t('detailsView.withField', { field: fieldName, value: text }) : text;
  return [{ key: field, label, icon }];
}

function heightChip(heightCm: number | undefined): DetailChip[] {
  if (typeof heightCm !== 'number' || !Number.isFinite(heightCm) || heightCm <= 0) return [];
  return [{ key: 'heightCm', label: formatHeight(heightCm), icon: 'arrow-up' }];
}

/** "About me" chips in a stable order. Fields the server did not send (or hides) are absent. */
export function buildAboutMe(details: PublicProfileDetails): DetailChip[] {
  const job = clean(details.jobTitle);
  return [
    ...heightChip(details.heightCm),
    ...(job ? [{ key: 'jobTitle', label: job, icon: 'briefcase' as IconName }] : []),
    ...ENUM_CHIPS.flatMap((spec) => enumChip(details, spec)),
  ];
}

export function buildLocation(details: PublicProfileDetails, distanceKm: number | undefined | null): DetailChip[] {
  const city = clean(details.homeCity);
  const distance = formatDistance(distanceKm);
  return [
    ...(city ? [{ key: 'homeCity', label: t('detailsView.livesIn', { city }), icon: 'map-pin' as IconName }] : []),
    ...(distance ? [{ key: 'distance', label: distance, icon: 'navigation' as IconName }] : []),
  ];
}

/** Everything the story shows from the details, ready to render. Never mutates its inputs. */
export function buildDetailsView(
  details: PublicProfileDetails | undefined | null,
  distanceKm?: number | null,
): DetailsView {
  const source = details ?? {};
  return {
    location: buildLocation(source, distanceKm),
    aboutMe: buildAboutMe(source),
    lookingFor: uniqueClean(source.lookingFor).map(lookingForLabel),
    interests: uniqueClean(source.interests).map((key) => ({
      key,
      label: interestLabel(key),
      emoji: interestEmoji(key),
    })),
    languages: uniqueClean(source.languages).map(languageLabel),
  };
}

/** One readable sentence for a group of chips, so a screen reader does not walk chip by chip. */
export function groupLabel(title: string, labels: readonly string[]): string {
  return t('detailsView.groupLabel', { title, items: labels.join(', ') });
}
