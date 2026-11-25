/**
 * User Throttler Guard
 *
 * Rate limits per authenticated user (not per IP). Must run after JwtAuthGuard.
 * Routes using it should @SkipThrottle() every named global throttler so the
 * per-IP limits are not applied on top.
 */

import { ExecutionContext, Injectable } from '@nestjs/common';
import { ThrottlerException, ThrottlerGuard } from '@nestjs/throttler';

export const REPORT_RATE_LIMIT = { limit: 10, ttl: 60 * 60 * 1000 };
const THROTTLER_NAME = 'safety-report';

@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Record<string, any>): Promise<string> {
    return `user:${req.user?.id ?? req.user?.sub ?? req.ip}`;
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const { req } = this.getRequestResponse(context);
    const tracker = await this.getTracker(req);
    const key = this.generateKey(context, tracker, THROTTLER_NAME);
    const { limit, ttl } = REPORT_RATE_LIMIT;

    const { isBlocked } = await this.storageService.increment(
      key,
      ttl,
      limit,
      ttl,
      THROTTLER_NAME,
    );
    if (isBlocked) {
      throw new ThrottlerException();
    }
    return true;
  }
}
