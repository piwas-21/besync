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
 */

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

const REPLAY_MESSAGES: Record<string, string> = {
  SOCIAL_TOKEN_REUSED: 'This sign-in was already used. Please sign in again.',
  SOCIAL_NONCE_INVALID: 'Sign-in expired or did not match. Please try again.',
  SOCIAL_NONCE_REQUIRED: 'Please update the app to continue.',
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

const GENERIC = 'Something went wrong. Please try again.';
const CONNECTION = "We couldn't reach BeSync. Check your connection and try again.";

/** User text for a replay-protection refusal (401 with a known code), else null. */
const replayMessageOf = (error: ErrorShape): string | null => {
  if (error.status !== 401) return null;
  if (error.code && REPLAY_MESSAGES[error.code]) return REPLAY_MESSAGES[error.code];
  // The server's message is the same text; match it when the code is not in the body.
  return Object.values(REPLAY_MESSAGES).find((text) => text === error.message) ?? null;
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
    return isNetwork ? CONNECTION : `${label} sign-in did not complete. Please try again.`;
  }

  if (status === 401 && lower.includes('not verified')) {
    return `Your ${label} email address is not verified. Verify it with ${label} and try again.`;
  }
  if (status === 401 && lower.includes('email')) {
    return `${label} did not share an email address. Allow email access for BeSync and try again.`;
  }
  if (status === 401) {
    return `${label} sign-in could not be verified. Please try again.`;
  }
  if (status === 409) {
    return 'An account with this email already exists. Sign in with your password.';
  }
  if (status === 400 && lower.includes('not configured')) {
    return `Sign in with ${label} is not available right now.`;
  }
  if (status === 400 && lower.includes('email')) {
    return `We need your email address to create your account. Allow email access in your ${label} settings and try again.`;
  }
  if (status === 403) {
    return 'This account is not active. Contact support if you think this is a mistake.';
  }
  if (status === 429) {
    return 'Too many attempts. Please wait a few minutes and try again.';
  }
  return GENERIC;
};

/** Message for a failed POST /gdpr/delete. The server's text says what to do, so it wins. */
export const mapDeletionError = (error: unknown, provider?: SocialProviderName): string => {
  const shape = readError(error);
  const { status, message, hasResponse, isNetwork } = shape;
  const replay = replayMessageOf(shape);
  if (replay) return replay;
  if (message.length > 0) return message;
  if (!hasResponse) {
    if (isNetwork) return CONNECTION;
    return provider
      ? `${PROVIDER_LABEL[provider]} confirmation did not complete. Please try again.`
      : GENERIC;
  }
  if (status === 429) return 'Too many attempts. Please wait a while and try again.';
  return GENERIC;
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
