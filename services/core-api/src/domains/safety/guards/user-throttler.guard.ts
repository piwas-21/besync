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
 * 404). Like the default in-memory throttler storage, state is per process.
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
const SWEEP_EVERY = 500;

interface WindowEntry {
  hits: number[];
  ttl: number;
}

export interface ConsumeResult {
  allowed: boolean;
  /** Milliseconds until a slot frees up (0 when allowed). */
  retryAfterMs: number;
  /** Timestamp token to hand back to refund(); only set when allowed. */
  token?: number;
}

/** Rolling-window counter keyed by string. */
export class SlidingWindowLimiter {
  private readonly entries = new Map<string, WindowEntry>();
  private calls = 0;

  tryConsume(key: string, limit: number, ttl: number, now: number = Date.now()): ConsumeResult {
    this.sweep(now);
    const entry = this.entries.get(key);
    const live = (entry?.hits ?? []).filter((t) => t > now - ttl);

    if (live.length >= limit) {
      this.entries.set(key, { hits: live, ttl });
      const oldest = live[0] ?? now;
      return { allowed: false, retryAfterMs: Math.max(0, oldest + ttl - now) };
    }

    this.entries.set(key, { hits: [...live, now], ttl });
    return { allowed: true, retryAfterMs: 0, token: now };
  }

  /** Give one hit back (the one recorded with this token). */
  refund(key: string, token: number): void {
    const entry = this.entries.get(key);
    if (!entry) return;
    const index = entry.hits.indexOf(token);
    if (index === -1) return;
    const hits = [...entry.hits.slice(0, index), ...entry.hits.slice(index + 1)];
    if (hits.length === 0) {
      this.entries.delete(key);
    } else {
      this.entries.set(key, { hits, ttl: entry.ttl });
    }
  }

  reset(): void {
    this.entries.clear();
    this.calls = 0;
  }

  /** Drop keys whose hits have all expired so the map cannot grow forever. */
  private sweep(now: number): void {
    this.calls += 1;
    if (this.calls % SWEEP_EVERY !== 0) return;
    for (const [key, entry] of this.entries) {
      if (entry.hits.every((t) => t <= now - entry.ttl)) {
        this.entries.delete(key);
      }
    }
  }
}

/** Refund callbacks of the requests currently inside a rate-limited handler. */
const pendingRefunds = new WeakMap<object, () => void>();

@Injectable()
export class UserThrottlerGuard implements CanActivate {
  /** One window store per guard instance (Nest keeps one per module). */
  private readonly limiter = new SlidingWindowLimiter();

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const options =
      this.reflector.getAllAndOverride<UserRateLimitOptions | undefined>(USER_RATE_LIMIT_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? REPORT_RATE_LIMIT;

    const req = context.switchToHttp().getRequest<Record<string, any>>();
    const key = `${options.name}:user:${req.user?.id ?? req.user?.sub ?? req.ip}`;

    const result = this.limiter.tryConsume(key, options.limit, options.ttl);
    if (!result.allowed) {
      const reply = context.switchToHttp().getResponse<{ header?: (k: string, v: unknown) => void }>();
      reply.header?.('Retry-After', Math.ceil(result.retryAfterMs / 1000));
      throw new ThrottlerException();
    }

    const token = result.token as number;
    pendingRefunds.set(req, () => this.limiter.refund(key, token));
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
      [context.getHandler(), context.getClass()],
    );
    const statuses = options?.refundStatuses ?? DEFAULT_REFUND_STATUSES;
    const req = context.switchToHttp().getRequest<object>();

    return next.handle().pipe(
      catchError((error: unknown) => {
        if (error instanceof HttpException && statuses.includes(error.getStatus())) {
          pendingRefunds.get(req)?.();
        }
        pendingRefunds.delete(req);
        return throwError(() => error);
      }),
    );
  }
}

/** Per-user rate limit for a route: guard + refund interceptor + config. */
export const UserRateLimit = (options: UserRateLimitOptions = REPORT_RATE_LIMIT) =>
  applyDecorators(
    SetMetadata(USER_RATE_LIMIT_KEY, options),
    UseGuards(UserThrottlerGuard),
    UseInterceptors(UserRateLimitRefundInterceptor),
  );
