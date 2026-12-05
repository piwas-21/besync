import { formatDate as formatAppDate, t, tp } from '../../i18n';
import { passDaysLeft } from './passDaysLeft';

export const formatDate = (iso: string | null): string =>
  iso ? formatAppDate(iso, { year: 'numeric', month: 'long', day: 'numeric' }) : '';

export const errorMessage = (err: unknown): string =>
  err instanceof Error && err.message ? err.message : t('toast.genericError');

/** The line under the Pause button: why it is unavailable, or what a pause holds. */
export function pauseHint(freezesLeft: number, expiresAt: string | null, now: number = Date.now()): string {
  if (freezesLeft <= 0) return t('premium.pause.none');
  const days = passDaysLeft(expiresAt, now);
  if (days <= 0) return t('premium.pause.noDays');
  return tp('premium.pause.hint', days);
}
