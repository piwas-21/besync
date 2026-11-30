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
  /** Height, education, work, languages, looking for (and star sign): the "Basics" group. */
  basics: DetailChip[];
  /** Exercise, drinking, smoking, cannabis, kids, family plans, then religion and politics when visible. */
  lifestyle: DetailChip[];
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

/** Basics: single-choice fields after height, work and the word lists: [field, icon, prefix with field name]. */
const BASICS_ENUMS: readonly EnumChipSpec[] = [
  ['educationLevel', 'education', false],
  ['starSign', 'starSign', false],
];

/** Lifestyle in display order. Religion and politics come last and only show when visible (never PREFER_NOT_TO_SAY). */
const LIFESTYLE_ENUMS: readonly EnumChipSpec[] = [
  ['exercise', 'exercise', false],
  ['drinking', 'drinking', false],
  ['smoking', 'smoking', false],
  ['cannabis', 'cannabis', false],
  ['kidsHas', 'kids', false],
  ['kidsWants', 'familyPlans', false],
  ['religion', 'religion', true],
  ['politics', 'politics', true],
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
  return [{ key: 'heightCm', label: formatHeight(heightCm), icon: 'height' }];
}

const listChip = (key: string, icon: IconName, label: string | null): DetailChip[] =>
  label ? [{ key, label, icon }] : [];

const joinWords = (words: readonly string[]): string | null => (words.length > 0 ? words.join(', ') : null);

/** Basics chips in a stable order (gender, height, education, work, languages, looking for, star sign). Fields the server did not send (or hides) are absent. */
export function buildBasics(details: PublicProfileDetails, gender?: string | null): DetailChip[] {
  const job = clean(details.jobTitle);
  const languages = joinWords(unique(uniqueClean(details.languages).map(languageLabel)));
  const looking = joinWords(unique(uniqueClean(details.lookingFor).map(lookingForLabel)));
  const [education, ...rest] = BASICS_ENUMS;
  const others = [
    ...heightChip(details.heightCm),
    ...enumChip(details, education),
    ...listChip('jobTitle', 'work', job),
    ...listChip('languages', 'languages', languages),
    ...listChip(
      'lookingFor',
      'lookingFor',
      looking ? t('detailsView.withField', { field: t('profileOptions.field.lookingFor'), value: looking }) : null,
    ),
    ...rest.flatMap((spec) => enumChip(details, spec)),
  ];
  // Gender leads the group, but never stands alone under a "Basics" header: with nothing else to
  // show it is left out (the same everywhere the story renders, the editor Preview included).
  return others.length > 0 ? [...listChip('gender', 'gender', clean(gender ?? undefined)), ...others] : [];
}

/** Lifestyle chips in a stable order. */
export function buildLifestyle(details: PublicProfileDetails): DetailChip[] {
  return LIFESTYLE_ENUMS.flatMap((spec) => enumChip(details, spec));
}

export function buildLocation(details: PublicProfileDetails, distanceKm: number | undefined | null): DetailChip[] {
  const city = clean(details.homeCity);
  const distance = formatDistance(distanceKm);
  return [
    ...(city ? [{ key: 'homeCity', label: t('detailsView.livesIn', { city }), icon: 'location' as IconName }] : []),
    ...(distance ? [{ key: 'distance', label: distance, icon: 'distance' as IconName }] : []),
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
  /** Already a readable word ("Woman"); shown first in Basics. */
  gender?: string | null,
): DetailsView {
  const source = details ?? {};
  return {
    location: buildLocation(source, distanceKm),
    basics: buildBasics(source, gender),
    lifestyle: buildLifestyle(source),
    // Deduped again after labelling: two keys may share a label (e.g. 'nl' and 'NL').
    lookingFor: unique(uniqueClean(source.lookingFor).map(lookingForLabel)),
    interests: chipsOf(source.interests, interestLabel, interestEmoji),
    favoriteInterest: favoriteChip(source),
    values: chipsOf(source.values, valueLabel, valueEmoji),
    causes: chipsOf(source.causes, causeLabel, causeEmoji),
    languages: unique(uniqueClean(source.languages).map(languageLabel)),
  };
}

