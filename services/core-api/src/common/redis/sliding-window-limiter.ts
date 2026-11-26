/**
 * In-process rolling-window counter.
 *
 * The single-instance fallback of {@link SlidingWindowService} (no Redis configured, or Redis
 * unreachable). State is per process: with two or more instances use the Redis-backed service.
 *
 * @module Common/Redis
 */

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

const SWEEP_EVERY = 500;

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
