/**
 * Redis configuration helpers
 *
 * `REDIS_URL` has two jobs: it is where the per-instance-independent state lives (rate-limit
 * windows, OTP bindings, selfie requests, the receipt queue) and it is the signal that the app
 * runs as a cluster (Socket.IO adapter + cross-instance event bus). Unset in development or
 * test means "single instance": everything falls back to process memory. Unset in a
 * production-like environment is a deployment mistake that would silently split state between
 * instances, so the app refuses to start.
 *
 * @module Common/Redis
 */

import { isProductionLike } from '../../domains/identity/config/runtime-env';

/** The configured Redis URL, or undefined when REDIS_URL is unset or blank. */
export function resolveRedisUrl(env: NodeJS.ProcessEnv): string | undefined {
  const raw = (env.REDIS_URL ?? '').trim();
  return raw.length > 0 ? raw : undefined;
}

/** True when REDIS_URL is set (cluster features are on). */
export function isRedisConfigured(env: NodeJS.ProcessEnv): boolean {
  return resolveRedisUrl(env) !== undefined;
}

/** Default per-command timeout of the main Redis client (ms). */
export const DEFAULT_REDIS_COMMAND_TIMEOUT_MS = 2000;

/**
 * `REDIS_COMMAND_TIMEOUT_MS`: how long one Redis command may take before it is rejected, so a slow
 * Redis cannot stall request handlers or hold database transactions open. Positive whole number of
 * milliseconds; unset, blank or invalid falls back to 2000.
 */
export function resolveRedisCommandTimeoutMs(raw: string | undefined): number {
  const parsed = Number((raw ?? '').trim());
  return Number.isInteger(parsed) && parsed > 0 ? parsed : DEFAULT_REDIS_COMMAND_TIMEOUT_MS;
}

/**
 * ioredis `retryStrategy` delay in ms for reconnect attempt number `times` (1-based), or null to
 * stop. Production-like: retry forever with a capped backoff, because shared state lives in
 * Redis and a restart of it must heal without restarting every instance. Development/test: give
 * up after 3 attempts so a missing local Redis does not spam the log.
 */
export function redisRetryDelayMs(times: number, env: NodeJS.ProcessEnv): number | null {
  if (!isProductionLike(env.NODE_ENV) && times > 3) return null;
  return Math.min(times * 100, 3000);
}

/**
 * Production-like environments (anything but NODE_ENV development/test) must have REDIS_URL:
 * without it every instance would keep its own rate limits, OTP bindings, selfie requests and
 * socket rooms. Throws a clear error; no-op elsewhere.
 */
export function assertRedisConfigured(env: NodeJS.ProcessEnv): void {
  if (isProductionLike(env.NODE_ENV) && !isRedisConfigured(env)) {
    throw new Error(
      'REDIS_URL is required in production: rate limits, phone/selfie verification state, ' +
        'WebSocket rooms and push-receipt checks are shared between instances through Redis. ' +
        'Set REDIS_URL (for example redis://redis:6379) or run with NODE_ENV=development.'
    );
  }
}
