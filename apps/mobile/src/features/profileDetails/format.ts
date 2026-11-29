import { t } from '../../i18n';

/** Matches the server cap (T-114): 100 means "100+ km". */
const DISTANCE_CAP_KM = 100;

/** "178 cm". */
export function formatHeight(cm: number): string {
  return t('profileOptions.heightValue', { cm: Math.round(cm) });
}

/**
 * The rounded public distance (T-114): 0 = under 1 km, 100 = 100+ km, absent = no line at all.
 * A non-finite or negative value from a broken payload also shows nothing.
 */
export function formatDistance(km: number | undefined | null): string | null {
  if (km === undefined || km === null || !Number.isFinite(km) || km < 0) return null;
  const whole = Math.round(km);
  if (whole < 1) return t('profileOptions.distance.under1');
  if (whole >= DISTANCE_CAP_KM) return t('profileOptions.distance.over100');
  return t('profileOptions.distance.km', { km: whole });
}
