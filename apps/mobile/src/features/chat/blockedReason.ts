import { t } from '../../i18n';

/**
 * The server's refusal text is English; never show it. Known reasons map to a key, anything
 * else gets a neutral localized line.
 */
export function blockedReasonText(reason: string): string {
  if (/unmatched|not matched/i.test(reason)) return t('chat.thread.reason.unmatched');
  if (/blocked/i.test(reason)) return t('chat.thread.reason.blocked');
  if (/no longer available|not available/i.test(reason)) return t('chat.thread.reason.unavailable');
  return t('chat.thread.reason.unknown');
}
