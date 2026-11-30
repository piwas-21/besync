import { t } from '../../../i18n';
import { formatHeightValue, type HeightUnit } from './heightUnits';
import { AGE_MAX, DISTANCE_MAX, HEIGHT_MAX, HEIGHT_MIN, type FilterDraft } from './types';

/** "25–34"; the top end reads "80+" ("25–80+", "80+"). */
export function ageHeading(d: Pick<FilterDraft, 'minAge' | 'maxAge'>): string {
  const open = d.maxAge >= AGE_MAX;
  if (open && d.minAge >= AGE_MAX) return t('discover.filters.ageHeadingFrom', { min: AGE_MAX });
  if (open) return t('discover.filters.ageHeadingOpen', { min: d.minAge, max: AGE_MAX });
  if (d.minAge === d.maxAge) return t('discover.filters.ageHeadingExact', { age: d.minAge });
  return t('discover.filters.ageHeading', { min: d.minAge, max: d.maxAge });
}

/** "Up to 40 km", or "No limit" at the 100+ end. */
export function distanceHeading(maxDistanceKm: number): string {
  return maxDistanceKm >= DISTANCE_MAX
    ? t('discover.filters.noLimit')
    : t('discover.filters.distanceUpTo', { km: maxDistanceKm });
}

/** "165–185 cm", "From 170 cm", "Up to 5'10"" or "Any height", in the chosen unit. */
export function heightHeading(d: Pick<FilterDraft, 'minHeightCm' | 'maxHeightCm'>, unit: HeightUnit): string {
  const open = { min: d.minHeightCm <= HEIGHT_MIN, max: d.maxHeightCm >= HEIGHT_MAX };
  if (open.min && open.max) return t('discover.filters.heightAny');
  if (open.max) return t('discover.filters.heightHeadingFrom', { min: formatHeightValue(d.minHeightCm, unit) });
  if (open.min) return t('discover.filters.heightHeadingUpTo', { max: formatHeightValue(d.maxHeightCm, unit) });
  return t('discover.filters.heightHeadingRange', {
    min: formatHeightValue(d.minHeightCm, unit, false),
    max: formatHeightValue(d.maxHeightCm, unit),
  });
}
