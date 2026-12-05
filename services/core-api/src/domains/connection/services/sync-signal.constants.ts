/**
 * Limits, karma values and messages of the Sync Signal feature (see sync-signal.service.ts).
 */

// Limits
/** Received signals returned when the client sends no limit. */
export const DEFAULT_RECEIVED_SIGNALS_LIMIT = 100;
export const FREE_DAILY_LIMIT = 1;
export const PREMIUM_DAILY_LIMIT = 5;
export const SIGNAL_EXPIRY_DAYS = 7;
export const DAY_MS = 24 * 60 * 60 * 1000;

// Karma rewards
export const SENDER_KARMA_BOOST = 0.2;
export const RECEIVER_KARMA_BOOST = 0.5;
/** Karma every profile starts with (schema default). */
export const KARMA_DEFAULT = 5.0;
/** Most karma that signals can ever add on top of the default. */
export const KARMA_SIGNAL_MAX_GAIN = 2.0;
/** Signals never push a karma score above this (5.0 default + 2.0 = 7.0). */
export const KARMA_SIGNAL_CEILING = KARMA_DEFAULT + KARMA_SIGNAL_MAX_GAIN;
/** Largest value the profiles.karma_score Decimal(3,1) column can hold. */
export const KARMA_COLUMN_MAX = 99.9;
/** Max signals per receiver per rolling 24h that still earn the receiver karma. */
export const RECEIVER_DAILY_KARMA_SIGNAL_CAP = 3;
/** Signals from accounts younger than this earn no karma for anyone. */
export const MIN_SENDER_ACCOUNT_AGE_DAYS = 7;

export const SIGNAL_VERIFICATION_REQUIRED_MESSAGE =
  'Verify your email or phone number before sending Sync Signals';
export const ALREADY_SENT_MESSAGE = 'You have already sent a Sync Signal to this user';
/** 400 code when the item a signal points at is not the receiver's (or no longer exists). */
export const SIGNAL_TARGET_INVALID = 'SIGNAL_TARGET_INVALID';
export const SIGNAL_NOT_FOUND = 'Sync Signal not found';
