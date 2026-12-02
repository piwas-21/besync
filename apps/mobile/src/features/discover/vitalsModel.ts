import type { IconName } from '../../design';
import { t, tp } from '../../i18n';
import { formatDistance, formatHeight } from '../profileDetails/format';
import { fieldLabel, languageLabel, optionLabel } from '../profileDetails/labels';
import { PREFER_NOT_TO_SAY, type EnumField, type PublicProfileDetails } from '../profileDetails/types';

/** One fact in the vitals row: a literal icon, the field it answers and a short value. */
export interface Vital {
  key: string;
  icon: IconName;
  /** "Height": the field, spoken first. */
  field: string;
  /** "178 cm": what is shown next to the icon. */
  value: string;
  /** "Height, 1 metre 78": what a screen reader says for the whole item. */
  a11y: string;
}

/**
 * The detail keys the vitals row already shows, so the Basics and Lifestyle cards further down do
 * not repeat them (height, languages, education, exercise, kids and family plans).
 */
export const VITAL_DETAIL_KEYS: ReadonlySet<string> = new Set([
  'heightCm',
  'languages',
  'educationLevel',
  'exercise',
  'kidsHas',
  'kidsWants',
]);

const MAX_LANGUAGES_SHOWN = 2;

const clean = (value: string | undefined): string | null => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

/** "1 metre 78" for 178 cm; a height under a metre is read in centimetres. */
function heightSpoken(cm: number): string {
  const whole = Math.round(cm);
  const metres = Math.floor(whole / 100);
  const rest = whole % 100;
  if (metres < 1) return t('discover.vitals.centimetres', { cm: whole });
  return rest === 0
    ? tp('discover.vitals.metresRound', metres)
    : tp('discover.vitals.metres', metres, { cm: rest });
}

const item = (key: string, icon: IconName, field: string, value: string, spoken?: string): Vital => ({
  key,
  icon,
  field,
  value,
  a11y: t('discover.vitals.item', { field, value: spoken ?? value }),
});

function enumVital(
  details: PublicProfileDetails,
  field: EnumField,
  icon: IconName,
  key: string = field,
): Vital[] {
  const value = clean(details[field]);
  if (!value || value === PREFER_NOT_TO_SAY) return [];
  return [item(key, icon, fieldLabel(field), optionLabel(field, value))];
}

/**
 * The vitals row: family plans and kids (the intention lives on the hero badge), height, where they are,
 * languages, education, exercise. A fact the server did not send (or the person keeps private) is
 * absent; with nothing to show the list is empty and the row does not render.
 */
export function buildVitals(
  details: PublicProfileDetails,
  distanceKm: number | null,
): Vital[] {
  const out: Vital[] = [];

  out.push(...enumVital(details, 'kidsWants', 'familyPlans'), ...enumVital(details, 'kidsHas', 'kids'));

  const height = details.heightCm;
  if (typeof height === 'number' && Number.isFinite(height) && height > 0) {
    out.push(item('heightCm', 'height', fieldLabel('heightCm'), formatHeight(height), heightSpoken(height)));
  }

  const city = clean(details.homeCity);
  const distance = formatDistance(distanceKm);
  if (city || distance) {
    out.push(
      item('location', 'location', t('discover.vitals.location'), [city, distance].filter(Boolean).join(' · ')),
    );
  }

  const languages = [...new Set((details.languages ?? []).map((l) => l.trim()).filter(Boolean))].map(languageLabel);
  if (languages.length > 0) {
    const extra = languages.length - MAX_LANGUAGES_SHOWN;
    const shown = languages.slice(0, MAX_LANGUAGES_SHOWN).join(', ');
    out.push(
      item(
        'languages',
        'languages',
        fieldLabel('languages'),
        extra > 0 ? t('discover.vitals.more', { items: shown, count: extra }) : shown,
        languages.join(', '),
      ),
    );
  }

  out.push(...enumVital(details, 'educationLevel', 'education'), ...enumVital(details, 'exercise', 'exercise'));
  return out;
}

/** With fewer vitals than this there is no row: a lone pill looks broken, so they become one meta line. */
export const MIN_VITALS_FOR_ROW = 3;

/** "Amsterdam · 4 km away": the few vitals as one inline line under the name; null when there are none. */
export function vitalsMetaLine(vitals: readonly Vital[]): string | null {
  return vitals.length === 0 ? null : vitals.map((vital) => vital.value).join(' · ');
}
