/**
 * Per-user rate limiting - unit tests for the rolling window and its refund.
 */

import { SlidingWindowLimiter } from './user-throttler.guard';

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
