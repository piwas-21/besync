/**
 * Friendly copy for social sign-in failures (pure, unit-testable).
 *
 * Backend contract (services/core-api identity):
 *  - POST /auth/social: 401 invalid token / Google email not verified / Apple email not verified,
 *    409 an account with this email exists and cannot be merged automatically, 400 email missing
 *    or provider not configured, 403 account not active, 429 rate limited.
 *  - Replay protection: 401 SOCIAL_TOKEN_REUSED / SOCIAL_NONCE_INVALID / SOCIAL_NONCE_REQUIRED on
 *    POST /auth/social, /auth/social/link and /gdpr/delete (body `code`).
 *  - POST /gdpr/delete: 401 wrong KIND of proof (USE_PASSWORD / USE_SOCIAL), stale token,
 *    403 provider not linked, 429 locked after too many wrong proofs.
 *
 * The texts shown to the person come from the dictionary (`errors.*`). The server's own English
 * texts below are only used to recognise a refusal when its `code` is missing; they are never shown.
 */

import { t, type TranslationKey } from '../i18n';

export type SocialProviderName = 'google' | 'apple';

export const PROVIDER_LABEL: Record<SocialProviderName, string> = {
  google: 'Google',
  apple: 'Apple',
};

/** A provider step that failed (not a cancel). Tells it apart from a request that never reached the server. */
export class SocialAuthError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'SocialAuthError';
    this.code = code;
  }
}

/** Replay-protection code -> the text the server sends for it and the message slot shown to the person. */
const REPLAY_REFUSALS: Record<string, { serverText: string; key: TranslationKey }> = {
  SOCIAL_TOKEN_REUSED: {
    serverText: 'This sign-in was already used. Please sign in again.',
    key: 'errors.social.tokenReused',
  },
  SOCIAL_NONCE_INVALID: {
    serverText: 'Sign-in expired or did not match. Please try again.',
    key: 'errors.social.nonceInvalid',
  },
  SOCIAL_NONCE_REQUIRED: {
    serverText: 'Please update the app to continue.',
    key: 'errors.social.nonceRequired',
  },
};

interface ErrorShape {
  status?: number;
  /** Machine-readable code from the response body, when the server sent one. */
  code?: string;
  message: string;
  hasResponse: boolean;
  /** An HTTP request (axios) that got no answer: offline, timeout, DNS. */
  isNetwork: boolean;
}

/** Reads status and server message from an axios-style error (or any thrown value). */
const readError = (error: unknown): ErrorShape => {
  const candidate = error as {
    isAxiosError?: unknown;
    message?: unknown;
    response?: { status?: unknown; data?: { message?: unknown; code?: unknown } };
  } | null;
  const response = candidate?.response;
  const raw = response?.data?.message;
  // class-validator answers with an array of messages
  const serverMessage = Array.isArray(raw) ? raw.join(' ') : raw;
  return {
    code: typeof response?.data?.code === 'string' ? response.data.code : undefined,
    status: typeof response?.status === 'number' ? response.status : undefined,
    message: typeof serverMessage === 'string' ? serverMessage : '',
    hasResponse: response !== undefined && response !== null,
    isNetwork: candidate?.isAxiosError === true && (response === undefined || response === null),
  };
};

/** The server's own message when it sent one (already user-facing for deletion errors). */
export const serverMessageOf = (error: unknown): string | null => {
  const { message } = readError(error);
  return message.length > 0 ? message : null;
};

const generic = (): string => t('errors.generic');
const connection = (): string => t('errors.connection');

/** User text for a replay-protection refusal (401 with a known code), else null. */
const replayMessageOf = (error: ErrorShape): string | null => {
  if (error.status !== 401) return null;
  const byCode = error.code ? REPLAY_REFUSALS[error.code] : undefined;
  if (byCode) return t(byCode.key);
  // The server's message is the same text; match it when the code is not in the body.
  const byText = Object.values(REPLAY_REFUSALS).find((refusal) => refusal.serverText === error.message);
  return byText ? t(byText.key) : null;
};

/** Message for a failed POST /auth/social (or the provider step before it). */
export const mapSocialLoginError = (error: unknown, provider: SocialProviderName): string => {
  const label = PROVIDER_LABEL[provider];
  const shape = readError(error);
  const { status, message, hasResponse, isNetwork } = shape;
  const lower = message.toLowerCase();
  const replay = replayMessageOf(shape);
  if (replay) return replay;

  if (!hasResponse) {
    return isNetwork ? connection() : t('errors.social.incomplete', { provider: label });
  }
  return answeredLoginMessage(status, lower, label);
};

/** 401 on POST /auth/social: an unverified email, an email the provider did not share, or a bad token. */
const unauthorizedLoginMessage = (lower: string, label: string): string => {
  if (lower.includes('not verified')) return t('errors.social.emailNotVerified', { provider: label });
  if (lower.includes('email')) return t('errors.social.emailNotShared', { provider: label });
  return t('errors.social.notVerified', { provider: label });
};

/** 400 on POST /auth/social: the provider is not set up, or the email is missing. */
const badRequestLoginMessage = (lower: string, label: string): string | null => {
  if (lower.includes('not configured')) return t('errors.social.unavailable', { provider: label });
  if (lower.includes('email')) return t('errors.social.emailNeeded', { provider: label });
  return null;
};

/** Message for a refusal the server answered, by status (`lower` is its message in lower case). */
const answeredLoginMessage = (status: number | undefined, lower: string, label: string): string => {
  switch (status) {
    case 401:
      return unauthorizedLoginMessage(lower, label);
    case 409:
      return t('errors.social.accountExists');
    case 400:
      return badRequestLoginMessage(lower, label) ?? generic();
    case 403:
      return t('errors.social.inactive');
    case 429:
      return t('errors.social.tooMany');
    default:
      return generic();
  }
};

/** Message for a failed POST /gdpr/delete. The server's text says what to do, so it wins. */
export const mapDeletionError = (error: unknown, provider?: SocialProviderName): string => {
  const shape = readError(error);
  const { status, message, hasResponse, isNetwork } = shape;
  const replay = replayMessageOf(shape);
  if (replay) return replay;
  if (message.length > 0) return message;
  if (!hasResponse) {
    if (isNetwork) return connection();
    return provider
      ? t('errors.deletion.incomplete', { provider: PROVIDER_LABEL[provider] })
      : generic();
  }
  if (status === 429) return t('errors.deletion.tooMany');
  return generic();
};

export type DeletionMode = 'password' | 'social';

/**
 * The proof kind the server actually wants, when its refusal says so (the account decides, not the
 * app): used to switch the delete dialog when the cached user is stale or has_password is not
 * known. Null for any other failure.
 */
export const deletionModeFromError = (error: unknown): DeletionMode | null => {
  const { status, message } = readError(error);
  if (status !== 401) return null;
  if (message.startsWith('This account signs in with Google or Apple')) return 'social';
  if (message.startsWith('This account has a password')) return 'password';
  return null;
};

/**
 * Which proof to offer in the delete dialog: `hasPassword === false` means a social-only account.
 * A server hint (see deletionModeFromError) overrides it; unknown defaults to the password form.
 */
export const resolveDeletionMode = (
  hasPassword: boolean | undefined,
  serverHint: DeletionMode | null,
): DeletionMode => {
  if (serverHint) return serverHint;
  return hasPassword === false ? 'social' : 'password';
};
