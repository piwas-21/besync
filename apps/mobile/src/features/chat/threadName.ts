import { t } from '../../i18n';
import { FALLBACK_NAME } from '../../services/notificationTarget';

/**
 * True when the thread title is a placeholder (a push opened it before the other person was
 * resolved, or the lookup failed), so copy must not address it as a name.
 */
export function isUnknownThreadName(name: string | null | undefined): boolean {
  return !name || name === FALLBACK_NAME || name === t('dates.push.fallbackName');
}
