/**
 * Rate-limited warning for "Redis-backed state fell back to this process's memory".
 *
 * In development and test that is the normal single-instance mode and stays silent. Production-like
 * environments are required to have Redis (see assertRedisConfigured), so a fallback there means an
 * outage: limits, OTP caps and similar state are then per instance only, and operators should hear
 * about it, but not once per request.
 *
 * @module Common/Redis
 */

import { Logger } from '@nestjs/common';
import { isProductionLike } from '../../domains/identity/config/runtime-env';

const DEFAULT_INTERVAL_MS = 60_000;

/** Returns a function to call on every fallback use; it logs at most once per interval. */
export function createFallbackWarner(
  logger: Logger,
  what: string,
  intervalMs: number = DEFAULT_INTERVAL_MS
): () => void {
  let lastWarnedAt = Number.NEGATIVE_INFINITY;
  return () => {
    if (!isProductionLike(process.env.NODE_ENV)) return;
    const now = Date.now();
    if (now - lastWarnedAt < intervalMs) return;
    lastWarnedAt = now;
    logger.warn(
      `Redis is unavailable: ${what} is using per-instance memory, so it is NOT shared between instances until Redis is back`
    );
  };
}
