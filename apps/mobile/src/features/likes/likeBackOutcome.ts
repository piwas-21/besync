/**
 * What happened when the user liked someone back from the Likes tab, in one shape for both
 * views (the one-at-a-time view and the Premium list).
 */

import { getApiErrorCode, isDailyLikesReached, isYourTurnLimit, PROFILE_PAUSED } from '../../api/apiError';

export type LikeBackOutcome =
  | { kind: 'match' }
  | { kind: 'sent' }
  | { kind: 'yourTurnLimit'; count: number; cap: number }
  | { kind: 'paused' }
  /** 429 DAILY_LIKES_REACHED: kept for older servers; a like back spends no daily like (T-221). */
  | { kind: 'dailyLimit' }
  | { kind: 'unavailable' }
  | { kind: 'failed' }
  | { kind: 'busy' };

export const statusOf = (err: unknown): number | undefined =>
  (err as { response?: { status?: number } } | null)?.response?.status;

/** Maps a failed like-back request to an outcome. `unavailable` (404) means the like is gone. */
export function outcomeFromError(err: unknown): LikeBackOutcome {
  const limit = isYourTurnLimit(err);
  if (limit) return { kind: 'yourTurnLimit', ...limit };
  if (getApiErrorCode(err) === PROFILE_PAUSED) return { kind: 'paused' };
  if (isDailyLikesReached(err)) return { kind: 'dailyLimit' };
  if (statusOf(err) === 404) return { kind: 'unavailable' };
  return { kind: 'failed' };
}
