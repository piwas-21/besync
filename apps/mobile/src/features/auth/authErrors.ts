/**
 * Plain-language messages for a failed sign-in or sign-up. The server's own text ("Invalid
 * credentials", "Request failed with status code 401") is never shown: what the person reads depends
 * only on what went wrong (the HTTP status, or no response at all), in the app's language.
 */

import { t } from '../../i18n';

export type AuthAttempt = 'login' | 'register';

const statusOf = (err: unknown): number | null => {
  if (typeof err !== 'object' || err === null) return null;
  const status = (err as { response?: { status?: unknown } }).response?.status;
  return typeof status === 'number' ? status : null;
};

/** True when the request never got an answer (offline, timeout, DNS): an axios error without a response. */
const isNetworkFailure = (err: unknown): boolean =>
  typeof err === 'object' && err !== null && statusOf(err) === null && 'isAxiosError' in err;

export function mapAuthError(err: unknown, attempt: AuthAttempt): string {
  const status = statusOf(err);
  if (status === 401) return t('auth.error.invalidCredentials');
  if (status === 409 && attempt === 'register') return t('auth.error.emailTaken');
  if (status === 403) return t('auth.error.inactive');
  if (status === 429) return t('auth.error.tooManyAttempts');
  if (status === 400 || status === 422) return t('auth.error.badInput');
  if (status !== null && status >= 500) return t('auth.error.server');
  if (isNetworkFailure(err)) return t('auth.error.network');
  return attempt === 'login' ? t('auth.login.failed') : t('auth.register.failed');
}
