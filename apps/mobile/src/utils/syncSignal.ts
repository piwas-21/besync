/**
 * Pure helpers for the Sync Signal UI (validation mirrors the backend SendSignalDto).
 */

import { t } from '../i18n';

export const MIN_SIGNAL_MESSAGE_LENGTH = 10;
export const MAX_SIGNAL_MESSAGE_LENGTH = 500;

export interface SignalMessageValidation {
  valid: boolean;
  /** The trimmed message that would be sent. */
  trimmed: string;
  /** Length of the trimmed message (what the server counts). */
  length: number;
  error: string | null;
}

export const validateSignalMessage = (message: string): SignalMessageValidation => {
  const trimmed = (message ?? '').trim();
  const length = trimmed.length;
  if (length === 0) {
    return { valid: false, trimmed, length, error: t('discover.signalError.empty') };
  }
  if (length < MIN_SIGNAL_MESSAGE_LENGTH) {
    return {
      valid: false,
      trimmed,
      length,
      error: t('discover.signalError.tooShort', { min: MIN_SIGNAL_MESSAGE_LENGTH }),
    };
  }
  if (length > MAX_SIGNAL_MESSAGE_LENGTH) {
    return {
      valid: false,
      trimmed,
      length,
      error: t('discover.signalError.tooLong', { max: MAX_SIGNAL_MESSAGE_LENGTH }),
    };
  }
  return { valid: true, trimmed, length, error: null };
};

export type SyncSignalErrorAction = 'premium' | 'verification' | 'removeProfile' | 'none';

export interface SyncSignalErrorInfo {
  message: string;
  /** Follow-up the UI may offer. 'premium' is only ever returned for free users. */
  action: SyncSignalErrorAction;
  /** Label for the soft link, when action is premium or verification. */
  actionLabel?: string;
}

const statusOf = (err: unknown): number | undefined =>
  (err as { response?: { status?: number } })?.response?.status;

const messageOf = (err: unknown): string => {
  const message = (err as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
  if (Array.isArray(message)) return message.join(' ');
  return typeof message === 'string' ? message : '';
};

/** Backend 403 "Your account cannot send Sync Signals" (inactive/deleted account), not the verification one. */
const isAccountRestrictedMessage = (message: string): boolean =>
  /cannot send|can't send|inactive/i.test(message) && !/verify/i.test(message);

export const mapSyncSignalError = (
  err: unknown,
  options: { isPremium?: boolean } = {},
): SyncSignalErrorInfo => {
  switch (statusOf(err)) {
    case 429:
      // Premium link only when the user is explicitly NOT premium; unknown status gets no upsell.
      return options.isPremium === false
        ? {
            message: t('discover.signalError.limitFree'),
            action: 'premium',
            actionLabel: t('discover.signalError.learnPremium'),
          }
        : { message: t('discover.signalError.limitRefresh'), action: 'none' };
    case 409:
      return { message: t('discover.signalError.alreadySent'), action: 'none' };
    case 403:
      if (isAccountRestrictedMessage(messageOf(err))) {
        return { message: t('discover.signalError.restricted'), action: 'none' };
      }
      return {
        message: t('discover.signalError.verify'),
        action: 'verification',
        actionLabel: t('discover.signalError.goVerification'),
      };
    case 404:
      return { message: t('discover.signalError.gone'), action: 'removeProfile' };
    case 400:
      return { message: t('discover.signalError.badRequest'), action: 'none' };
    default:
      return { message: t('discover.signalError.generic'), action: 'none' };
  }
};
