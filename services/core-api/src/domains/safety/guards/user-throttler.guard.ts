/**
 * Per-user rate limiting
 *
 * Limits an authenticated user (not an IP) on a route. Must run after
 * JwtAuthGuard. Apply with the {@link UserRateLimit} decorator and
 * @SkipThrottle() every named global throttler on the same route so the
 * per-IP limits are not stacked on top.
 *
 * Why this is not a ThrottlerGuard subclass: the throttler storage contract is
 * increment-only, so a request that turns out to be a client error (400
 * validation / 404 unknown target) could never be given its quota back. This
 * guard keeps a rolling window of hits per key and an interceptor refunds the
 * hit when the handler fails with one of `refundStatuses` (default 400 and
 * 404). The windows live in Redis ({@link SlidingWindowService}), so the limits
 * hold across instances; without Redis they fall back to per-process memory.
 */

import {
  applyDecorators,
  CallHandler,
  CanActivate,
  ExecutionContext,
  HttpException,
  Injectable,
  NestInterceptor,
  SetMetadata,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ThrottlerException } from '@nestjs/throttler';
import { catchError, Observable, throwError } from 'rxjs';
import { SlidingWindowService } from '../../../common/redis/sliding-window.service';

// Kept here for existing importers; the class lives with the rest of the Redis helpers.
export { SlidingWindowLimiter } from '../../../common/redis/sliding-window-limiter';
export type { ConsumeResult } from '../../../common/redis/sliding-window-limiter';

export interface UserRateLimitOptions {
  /** Namespace of the counter, also part of the storage key. */
  name: string;
  /** Maximum hits per window. */
  limit: number;
  /** Window length in milliseconds. */
  ttl: number;
  /** HTTP statuses of failed requests that do not count. Default [400, 404]. */
  refundStatuses?: readonly number[];
}

export const REPORT_RATE_LIMIT: UserRateLimitOptions = {
  name: 'safety-report',
  limit: 10,
  ttl: 60 * 60 * 1000,
};

export const OTP_SEND_RATE_LIMIT: UserRateLimitOptions = {
  name: 'phone-send-otp',
  limit: 3,
  ttl: 10 * 60 * 1000,
  // Invalid input, and requests where no code was sent (503 provider down, 429
  // from the per-number limits), do not use up the user's quota.
  refundStatuses: [400, 404, 429, 503],
};

/** One account asking for codes to one number. */
export const OTP_PHONE_USER_LIMIT = { limit: 3, ttl: 10 * 60 * 1000 };

/**
 * Codes sent to one number whoever asks: bounds SMS spend per number.
 * Higher than the per user/number limit, so one account (3 codes / 10 min in
 * total) cannot use it up alone. It is NOT lockout-proof: four or more
 * colluding accounts can exhaust it for a window.
 */
export const OTP_PHONE_GLOBAL_LIMIT = { limit: 10, ttl: 10 * 60 * 1000 };

/**
 * Code checks per user. Failed requests still count (no refund): the
 * per-verification attempt cap is the finer limit, this one stops a user
 * cycling through many verifications.
 */
export const OTP_VERIFY_RATE_LIMIT: UserRateLimitOptions = {
  name: 'phone-verify',
  limit: 10,
  ttl: 10 * 60 * 1000,
  refundStatuses: [],
};

/** Rekognition costs money: 5 verification starts / selfie uploads per user per hour. */
export const VERIFICATION_INITIATE_RATE_LIMIT: UserRateLimitOptions = {
  name: 'verification-initiate',
  limit: 5,
  ttl: 60 * 60 * 1000,
};

export const VERIFICATION_UPLOAD_RATE_LIMIT: UserRateLimitOptions = {
  name: 'verification-upload',
  limit: 5,
  ttl: 60 * 60 * 1000,
};

const DEFAULT_REFUND_STATUSES: readonly number[] = [400, 404];
const USER_RATE_LIMIT_KEY = 'user-rate-limit';

/** Refund callbacks of the requests currently inside a rate-limited handler. */
const pendingRefunds = new WeakMap<object, () => Promise<void>>();

@Injectable()
export class UserThrottlerGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    /** Redis-backed windows shared by every instance (in-process fallback without Redis). */
    private readonly windows: SlidingWindowService
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const options =
      this.reflector.getAllAndOverride<UserRateLimitOptions | undefined>(USER_RATE_LIMIT_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? REPORT_RATE_LIMIT;

    const req = context
      .switchToHttp()
      .getRequest<{ user?: { id?: string; sub?: string }; ip?: string }>();
    const key = `${options.name}:user:${req.user?.id ?? req.user?.sub ?? req.ip}`;

    const result = await this.windows.tryConsume(key, options.limit, options.ttl);
    if (!result.allowed) {
      const reply = context
        .switchToHttp()
        .getResponse<{ header?: (k: string, v: unknown) => void }>();
      reply.header?.('Retry-After', Math.ceil(result.retryAfterMs / 1000));
      throw new ThrottlerException();
    }

    const token = result.token as string;
    pendingRefunds.set(req, () => this.windows.refund(key, token));
    return true;
  }
}

/** Gives the hit back when the handler (or its pipes) fails with a refundable status. */
@Injectable()
export class UserRateLimitRefundInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const options = this.reflector.getAllAndOverride<UserRateLimitOptions | undefined>(
      USER_RATE_LIMIT_KEY,
      [context.getHandler(), context.getClass()]
    );
    const statuses = options?.refundStatuses ?? DEFAULT_REFUND_STATUSES;
    const req = context.switchToHttp().getRequest<object>();

    return next.handle().pipe(
      catchError((error: unknown) => {
        if (error instanceof HttpException && statuses.includes(error.getStatus())) {
          // Fire and forget: the client error must go out even if Redis is slow (refund never throws)
          void pendingRefunds.get(req)?.();
        }
        pendingRefunds.delete(req);
        return throwError(() => error);
      })
    );
  }
}

/** Per-user rate limit for a route: guard + refund interceptor + config. */
export const UserRateLimit = (options: UserRateLimitOptions = REPORT_RATE_LIMIT) =>
  applyDecorators(
    SetMetadata(USER_RATE_LIMIT_KEY, options),
    UseGuards(UserThrottlerGuard),
    UseInterceptors(UserRateLimitRefundInterceptor)
  );
