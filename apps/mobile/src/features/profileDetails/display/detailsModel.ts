import type { IconName } from '../../../design';
import { t, type TranslationKey } from '../../../i18n';
import { formatDistance, formatHeight } from '../format';
import {
  causeEmoji,
  causeLabel,
  interestEmoji,
  interestLabel,
  languageLabel,
  lookingForLabel,
  optionLabel,
  valueEmoji,
  valueLabel,
} from '../labels';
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
  /** The interest the person marked as favorite (one of `interests`), or null. */
  favoriteInterest: InterestChip | null;
  /** Qualities I value (T-206). */
  values: InterestChip[];
  /** Causes I care about (T-206). */
  causes: InterestChip[];
  languages: string[];
}

const clean = (value: string | undefined): string | null => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

const unique = (values: readonly string[]): string[] => values.filter((v, i) => values.indexOf(v) === i);

const uniqueClean = (values: readonly string[] | undefined): string[] =>
  unique((values ?? []).map((v) => v.trim()).filter((v) => v.length > 0));

type EnumChipSpec = readonly [EnumField | SensitiveField, IconName | null, boolean];

/** Single-choice fields in display order: [field, icon, prefix the label with the field name]. */
const ENUM_CHIPS: readonly EnumChipSpec[] = [
  ['educationLevel', 'book-open', false],
  ['exercise', 'activity', false],
  ['drinking', 'coffee', false],
  ['smoking', null, false],
  ['cannabis', null, false],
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

const chipsOf = (
  keys: readonly string[] | undefined,
  label: (key: string) => string,
  emoji: (key: string) => string | null,
): InterestChip[] => uniqueClean(keys).map((key) => ({ key, label: label(key), emoji: emoji(key) }));

/** The favorite counts only while it is still one of the shown interests. */
function favoriteChip(details: PublicProfileDetails): InterestChip | null {
  const key = clean(details.favoriteInterest);
  if (!key || !uniqueClean(details.interests).includes(key)) return null;
  return { key, label: interestLabel(key), emoji: interestEmoji(key) };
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
    // Deduped again after labelling: two keys may share a label (e.g. 'nl' and 'NL').
    lookingFor: unique(uniqueClean(source.lookingFor).map(lookingForLabel)),
    interests: chipsOf(source.interests, interestLabel, interestEmoji),
    favoriteInterest: favoriteChip(source),
    values: chipsOf(source.values, valueLabel, valueEmoji),
    causes: chipsOf(source.causes, causeLabel, causeEmoji),
    languages: unique(uniqueClean(source.languages).map(languageLabel)),
  };
}

