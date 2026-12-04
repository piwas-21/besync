/**
 * Policies and constants of the login backoff (see LoginBackoffService).
 *
 * @module Common/Redis
 */

export interface BackoffPolicy {
  maxFailures: number;
  windowSeconds: number;
  baseLockSeconds: number;
  maxLockSeconds: number;
}

export const DAY_SECONDS = 24 * 60 * 60;

/** Per (email, IP): 5 failures / 15 min -> 15 min lock, doubling per repeat, max 24h. */
export const PAIR_POLICY: BackoffPolicy = {
  maxFailures: 5,
  windowSeconds: 15 * 60,
  baseLockSeconds: 15 * 60,
  maxLockSeconds: DAY_SECONDS,
};

/**
 * Email-wide guard against distributed guessing. Deliberately hard to trigger, so a handful of
 * attacker IPs can never lock the owner out: it needs BOTH at least 50 failures AND at least 20
 * distinct failing IPs inside one hour. The lock is short (15 minutes) and does not escalate.
 */
export const EMAIL_WIDE = {
  minFailures: 50,
  minDistinctIps: 20,
  windowSeconds: 60 * 60,
  lockSeconds: 15 * 60,
};

// Kept for existing callers / specs
export const LOGIN_MAX_FAILURES = PAIR_POLICY.maxFailures;
export const LOGIN_BASE_LOCK_SECONDS = PAIR_POLICY.baseLockSeconds;
export const LOGIN_MAX_LOCK_SECONDS = PAIR_POLICY.maxLockSeconds;

/** How long the escalation level is remembered after a lockout. */
export const LEVEL_MEMORY_SECONDS = DAY_SECONDS;
/** Lives longer than any lock, so a cleared generation never resurrects an old lock. */
export const GENERATION_TTL_SECONDS = 2 * DAY_SECONDS;

export const PAIR_SCOPE = 'login';
export const EMAIL_SCOPE = 'login-email';
export const KEY_PREFIX = 'auth:backoff:';
export const MEMORY_SWEEP_THRESHOLD = 5000;
