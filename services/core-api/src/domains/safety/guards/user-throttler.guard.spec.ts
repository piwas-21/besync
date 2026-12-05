/**
 * Per-user rate limiting - unit tests for the rolling window and its refund.
 */

import { HttpException } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { lastValueFrom, throwError } from 'rxjs';
import {
  SlidingWindowLimiter,
  UserRateLimitOptions,
  UserRateLimitRefundInterceptor,
  UserThrottlerGuard,
} from './user-throttler.guard';
import { SlidingWindowService } from '../../../common/redis/sliding-window.service';
import {
  connectSecondInstance,
  createDisconnectedRedisService,
  createMockRedisService,
} from '../../../common/redis/testing/mock-redis';

describe('SlidingWindowLimiter', () => {
  const TTL = 1000;
  let limiter: SlidingWindowLimiter;

  beforeEach(() => {
    limiter = new SlidingWindowLimiter();
  });

  it('allows up to the limit and then refuses with a retry-after', () => {
    for (let i = 0; i < 3; i++) {
      expect(limiter.tryConsume('k', 3, TTL, 100 + i).allowed).toBe(true);
    }
    const blocked = limiter.tryConsume('k', 3, TTL, 200);
    expect(blocked.allowed).toBe(false);
    // oldest hit at 100 frees up at 1100
    expect(blocked.retryAfterMs).toBe(900);
  });

  it('frees a slot once the oldest hit leaves the window', () => {
    limiter.tryConsume('k', 2, TTL, 0);
    limiter.tryConsume('k', 2, TTL, 500);

    expect(limiter.tryConsume('k', 2, TTL, 900).allowed).toBe(false);
    expect(limiter.tryConsume('k', 2, TTL, 1001).allowed).toBe(true);
  });

  it('keeps keys independent', () => {
    limiter.tryConsume('a', 1, TTL, 0);

    expect(limiter.tryConsume('a', 1, TTL, 1).allowed).toBe(false);
    expect(limiter.tryConsume('b', 1, TTL, 1).allowed).toBe(true);
  });

  it('gives a hit back on refund', () => {
    const first = limiter.tryConsume('k', 1, TTL, 10);
    expect(limiter.tryConsume('k', 1, TTL, 20).allowed).toBe(false);

    limiter.refund('k', first.token as number);

    expect(limiter.tryConsume('k', 1, TTL, 30).allowed).toBe(true);
  });

  it('refund only gives back the hit it was issued for', () => {
    limiter.tryConsume('k', 2, TTL, 10);
    const second = limiter.tryConsume('k', 2, TTL, 20);

    limiter.refund('k', second.token as number);
    limiter.refund('k', second.token as number); // double refund is a no-op

    expect(limiter.tryConsume('k', 2, TTL, 30).allowed).toBe(true);
    expect(limiter.tryConsume('k', 2, TTL, 31).allowed).toBe(false);
  });

  it('refund of an unknown key or an expired hit is a no-op', () => {
    expect(() => limiter.refund('nope', 1)).not.toThrow();
    const hit = limiter.tryConsume('k', 1, TTL, 0);
    limiter.tryConsume('k', 1, TTL, 2000); // hit 0 has left the window
    limiter.refund('k', hit.token as number);
    expect(limiter.tryConsume('k', 1, TTL, 2001).allowed).toBe(false);
  });

  it('does not grow forever: expired keys are swept', () => {
    for (let i = 0; i < 600; i++) {
      limiter.tryConsume(`user-${i}`, 1, TTL, 0);
    }
    // the next sweep (every 500th call) drops the stale keys
    for (let i = 0; i < 500; i++) {
      limiter.tryConsume('fresh', 1000, TTL, 5000 + i);
    }
    expect((limiter as any).entries.size).toBeLessThan(10);
  });
});

describe('UserThrottlerGuard / UserRateLimitRefundInterceptor across instances', () => {
  const options: UserRateLimitOptions = { name: 'test-limit', limit: 2, ttl: 60_000 };
  const reflector = { getAllAndOverride: jest.fn().mockReturnValue(options) } as any;

  const context = (userId: string, req: Record<string, unknown> = { user: { id: userId } }) => {
    const reply = { header: jest.fn() };
    return {
      req,
      reply,
      ctx: {
        getHandler: () => undefined,
        getClass: () => undefined,
        switchToHttp: () => ({ getRequest: () => req, getResponse: () => reply }),
      } as any,
    };
  };

  /** Two API instances: separate guards, one Redis. */
  const twoInstances = () => {
    const redisA = createMockRedisService();
    const guardA = new UserThrottlerGuard(reflector, new SlidingWindowService(redisA));
    const guardB = new UserThrottlerGuard(
      reflector,
      new SlidingWindowService(connectSecondInstance(redisA))
    );
    return { guardA, guardB };
  };

  it('allows up to the limit across instances, then answers 429 with Retry-After', async () => {
    const { guardA, guardB } = twoInstances();

    await expect(guardA.canActivate(context('u1').ctx)).resolves.toBe(true);
    await expect(guardB.canActivate(context('u1').ctx)).resolves.toBe(true);

    const blocked = context('u1');
    await expect(guardA.canActivate(blocked.ctx)).rejects.toBeInstanceOf(ThrottlerException);
    expect(blocked.reply.header).toHaveBeenCalledWith('Retry-After', expect.any(Number));
    const retryAfter = blocked.reply.header.mock.calls[0][1] as number;
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(60);
  });

  it('counts per user, and per IP for an unauthenticated request', async () => {
    const { guardA, guardB } = twoInstances();
    await guardA.canActivate(context('u1').ctx);
    await guardA.canActivate(context('u1').ctx);

    await expect(guardB.canActivate(context('u2').ctx)).resolves.toBe(true);
    await expect(guardB.canActivate(context('x', { ip: '10.0.0.1' }).ctx)).resolves.toBe(true);
    await expect(guardB.canActivate(context('x', { ip: '10.0.0.1' }).ctx)).resolves.toBe(true);
    await expect(guardB.canActivate(context('x', { ip: '10.0.0.1' }).ctx)).rejects.toBeInstanceOf(
      ThrottlerException
    );
  });

  it('50 parallel requests of one user over both instances let exactly `limit` through', async () => {
    const { guardA, guardB } = twoInstances();

    const results = await Promise.allSettled(
      Array.from({ length: 50 }, (_, i) =>
        (i % 2 === 0 ? guardA : guardB).canActivate(context('u1').ctx)
      )
    );

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(2);
  });

  describe('refund', () => {
    const interceptor = new UserRateLimitRefundInterceptor({
      getAllAndOverride: jest.fn().mockReturnValue({ ...options, refundStatuses: [400, 404] }),
    } as any);
    const failWith = (request: ReturnType<typeof context>, status: number) =>
      lastValueFrom(
        interceptor.intercept(request.ctx, {
          handle: () => throwError(() => new HttpException('x', status)),
        })
      ).catch(() => undefined);

    it('a refundable failure on instance A gives the slot back for instance B', async () => {
      const { guardA, guardB } = twoInstances();
      await guardA.canActivate(context('u1').ctx);
      const failing = context('u1');
      await guardA.canActivate(failing.ctx);
      await expect(guardB.canActivate(context('u1').ctx)).rejects.toBeInstanceOf(
        ThrottlerException
      );

      await failWith(failing, 400);
      await new Promise((resolve) => setImmediate(resolve)); // the refund is fire-and-forget

      await expect(guardB.canActivate(context('u1').ctx)).resolves.toBe(true);
    });

    it('a non-refundable failure (500) keeps the hit', async () => {
      const { guardA, guardB } = twoInstances();
      await guardA.canActivate(context('u1').ctx);
      const failing = context('u1');
      await guardA.canActivate(failing.ctx);

      await failWith(failing, 500);
      await new Promise((resolve) => setImmediate(resolve));

      await expect(guardB.canActivate(context('u1').ctx)).rejects.toBeInstanceOf(
        ThrottlerException
      );
    });
  });

  it('falls back to per-process limits when Redis is down (single instance keeps working)', async () => {
    const guard = new UserThrottlerGuard(
      reflector,
      new SlidingWindowService(createDisconnectedRedisService())
    );

    await expect(guard.canActivate(context('u1').ctx)).resolves.toBe(true);
    await expect(guard.canActivate(context('u1').ctx)).resolves.toBe(true);
    await expect(guard.canActivate(context('u1').ctx)).rejects.toBeInstanceOf(ThrottlerException);
  });
});
