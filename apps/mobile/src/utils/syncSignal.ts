/**
 * Pure helpers for the Sync Signal UI (validation mirrors the backend SendSignalDto).
 */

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
    return { valid: false, trimmed, length, error: 'Write a short message about why you are reaching out.' };
  }
  if (length < MIN_SIGNAL_MESSAGE_LENGTH) {
    return {
      valid: false,
      trimmed,
      length,
      error: `Message must be at least ${MIN_SIGNAL_MESSAGE_LENGTH} characters.`,
    };
  }
  if (length > MAX_SIGNAL_MESSAGE_LENGTH) {
    return {
      valid: false,
      trimmed,
      length,
      error: `Message must be at most ${MAX_SIGNAL_MESSAGE_LENGTH} characters.`,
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

export const mapSyncSignalError = (
  err: unknown,
  options: { isPremium?: boolean } = {},
): SyncSignalErrorInfo => {
  switch (statusOf(err)) {
    case 429:
      return options.isPremium
        ? { message: "You've used today's Sync Signals. They refresh tomorrow.", action: 'none' }
        : {
            message: "You've used today's Sync Signals.",
            action: 'premium',
            actionLabel: 'Learn about Premium',
          };
    case 409:
      return { message: "You've already sent a Sync Signal to this person.", action: 'none' };
    case 403:
      return {
        message: 'Verify your email or phone to send Sync Signals.',
        action: 'verification',
        actionLabel: 'Go to Verification',
      };
    case 404:
      return { message: 'This profile is no longer available.', action: 'removeProfile' };
    case 400:
      return { message: 'This Sync Signal could not be sent. Please check your message.', action: 'none' };
    default:
      return { message: 'Something went wrong. Please try again.', action: 'none' };
  }
};
