/**
 * Reading the stable machine-readable `code` the core API puts on refusals
 * (e.g. YOUR_TURN_LIMIT, CONVERSATION_CLOSED, AVAILABILITY_CHANGE_LIMIT).
 */

export const YOUR_TURN_LIMIT = 'YOUR_TURN_LIMIT';
/** 409 code of a new like / Sync Signal sent while your own profile is paused (T-075). */
export const PROFILE_PAUSED = 'PROFILE_PAUSED';
/** Server cap on conversations waiting for your answer; used only when a response omits it. */
const DEFAULT_YOUR_TURN_CAP = 6;

interface ErrorBody {
  code?: unknown;
  yourTurnCount?: unknown;
  cap?: unknown;
}

const responseOf = (err: unknown): { status?: number; data?: ErrorBody } | undefined => {
  if (typeof err !== 'object' || err === null) return undefined;
  const response = (err as { response?: unknown }).response;
  return typeof response === 'object' && response !== null
    ? (response as { status?: number; data?: ErrorBody })
    : undefined;
};

/** The `code` of an API error response, or null (network error, other shape). */
export const getApiErrorCode = (err: unknown): string | null => {
  const data = responseOf(err)?.data;
  return data && typeof data.code === 'string' ? data.code : null;
};

/** `{ count, cap }` when the error is the 409 "too many people are waiting for you", else null. */
export const isYourTurnLimit = (err: unknown): { count: number; cap: number } | null => {
  const response = responseOf(err);
  if (response?.status !== 409 || getApiErrorCode(err) !== YOUR_TURN_LIMIT) return null;
  const { yourTurnCount, cap } = response.data ?? {};
  return {
    count: typeof yourTurnCount === 'number' ? yourTurnCount : DEFAULT_YOUR_TURN_CAP,
    cap: typeof cap === 'number' ? cap : DEFAULT_YOUR_TURN_CAP,
  };
};

/** True for the 409 PROFILE_PAUSED: the UI says "Your profile is paused - resume to like". */
export const isProfilePaused = (err: unknown): boolean =>
  responseOf(err)?.status === 409 && getApiErrorCode(err) === PROFILE_PAUSED;

/** 429 code of a like sent after today's allowance is used up (T-197). */
export const DAILY_LIKES_REACHED = 'DAILY_LIKES_REACHED';

/** True for the 429 DAILY_LIKES_REACHED: the UI shows "That's today's set", not a generic error. */
export const isDailyLikesReached = (err: unknown): boolean =>
  responseOf(err)?.status === 429 && getApiErrorCode(err) === DAILY_LIKES_REACHED;
