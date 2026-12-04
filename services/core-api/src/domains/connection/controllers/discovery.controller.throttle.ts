/**
 * The throttle pair of the discovery endpoints: the global throttlers are skipped and a per-user
 * rate limit takes over.
 *
 * @module Connection/Discovery
 */

import { applyDecorators } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { UserRateLimit, type UserRateLimitOptions } from '../../safety/guards/user-throttler.guard';

export const PerUserLimit = (options: UserRateLimitOptions) =>
  applyDecorators(
    SkipThrottle({ default: true, short: true, medium: true, long: true }),
    UserRateLimit(options)
  );
