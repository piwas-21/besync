/**
 * LoginBackoffService - per-account lockout with exponential backoff
 */

import { HttpException } from '@nestjs/common';
import {
  LoginBackoffService,
  LOGIN_BASE_LOCK_SECONDS,
  LOGIN_MAX_FAILURES,
  LOGIN_MAX_LOCK_SECONDS,
} from './login-backoff.service';

/** In-memory fake of the Redis commands the service uses (TTL driven by a fake clock). */
function fakeRedis() {
  const store = new Map<string, { value: number; expiresAt: number }>();
  const now = () => Date.now();
  const live = (key: string) => {
    const entry = store.get(key);
    if (entry && entry.expiresAt <= now()) {
      store.delete(key);
      return undefined;
    }
    return entry;
  };
  return {
    store,
    connected: true,
    isConnected() {
      return this.connected;
    },
    async incrWithTtl(key: string, ttl: number) {
      const entry = live(key);
      if (!entry) {
        store.set(key, { value: 1, expiresAt: now() + ttl * 1000 });
        return 1;
      }
      entry.value += 1;
      return entry.value;
    },
    async set(key: string, _value: string, ttl: number) {
      store.set(key, { value: 1, expiresAt: now() + ttl * 1000 });
    },
    async del(key: string) {
      store.delete(key);
    },
    async get(key: string) {
      const entry = live(key);
      return entry ? String(entry.value) : null;
    },
    async ttl(key: string) {
      const entry = live(key);
      return entry ? Math.ceil((entry.expiresAt - now()) / 1000) : -2;
    },
  };
}

const EMAIL = 'person@example.com';

describe('LoginBackoffService', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-01-01T00:00:00Z'));
  });
  afterEach(() => jest.useRealTimers());

  const failTimes = async (service: LoginBackoffService, times: number, email = EMAIL) => {
    for (let i = 0; i < times; i++) await service.recordFailure('login', email);
  };

  describe.each([
    ['redis', true],
    ['in-memory fallback (Redis down)', false],
  ])('backed by %s', (_label, redisUp) => {
    let redis: ReturnType<typeof fakeRedis>;
    let service: LoginBackoffService;

    beforeEach(() => {
      redis = fakeRedis();
      redis.connected = redisUp as boolean;
      service = new LoginBackoffService(redis as any);
    });

    it('does not lock before the threshold', async () => {
      await failTimes(service, LOGIN_MAX_FAILURES - 1);
      await expect(service.assertNotLocked('login', EMAIL)).resolves.toBeUndefined();
    });

    it('locks for 15 minutes on the 5th failure with a 429', async () => {
      await failTimes(service, LOGIN_MAX_FAILURES);

      const error = await service.assertNotLocked('login', EMAIL).catch((e) => e);

      expect(error).toBeInstanceOf(HttpException);
      expect(error.getStatus()).toBe(429);
      expect(error.getResponse().retryAfterSeconds).toBeLessThanOrEqual(LOGIN_BASE_LOCK_SECONDS);
      expect(error.getResponse().retryAfterSeconds).toBeGreaterThan(LOGIN_BASE_LOCK_SECONDS - 5);
    });

    it('unlocks after the lock expires', async () => {
      await failTimes(service, LOGIN_MAX_FAILURES);
      jest.advanceTimersByTime((LOGIN_BASE_LOCK_SECONDS + 1) * 1000);

      await expect(service.assertNotLocked('login', EMAIL)).resolves.toBeUndefined();
    });

    it('doubles the lock for a repeat offender (15m, 30m, 60m)', async () => {
      const lockSeconds = async () => {
        const error = await service.assertNotLocked('login', EMAIL).catch((e) => e);
        return error.getResponse().retryAfterSeconds as number;
      };

      await failTimes(service, LOGIN_MAX_FAILURES);
      expect(await lockSeconds()).toBeLessThanOrEqual(15 * 60);
      jest.advanceTimersByTime((15 * 60 + 1) * 1000);

      await failTimes(service, LOGIN_MAX_FAILURES);
      const second = await lockSeconds();
      expect(second).toBeGreaterThan(15 * 60);
      expect(second).toBeLessThanOrEqual(30 * 60);
      jest.advanceTimersByTime((30 * 60 + 1) * 1000);

      await failTimes(service, LOGIN_MAX_FAILURES);
      const third = await lockSeconds();
      expect(third).toBeGreaterThan(30 * 60);
      expect(third).toBeLessThanOrEqual(60 * 60);
    });

    it('a success clears the counter, so failures start from zero', async () => {
      await failTimes(service, LOGIN_MAX_FAILURES - 1);
      await service.reset('login', EMAIL);
      await failTimes(service, LOGIN_MAX_FAILURES - 1);

      await expect(service.assertNotLocked('login', EMAIL)).resolves.toBeUndefined();
    });

    it('failures outside the 15 minute window do not accumulate', async () => {
      await failTimes(service, LOGIN_MAX_FAILURES - 1);
      jest.advanceTimersByTime(16 * 60 * 1000);
      await failTimes(service, LOGIN_MAX_FAILURES - 1);

      await expect(service.assertNotLocked('login', EMAIL)).resolves.toBeUndefined();
    });

    it('is per account: another email is unaffected', async () => {
      await failTimes(service, LOGIN_MAX_FAILURES);

      await expect(service.assertNotLocked('login', 'other@example.com')).resolves.toBeUndefined();
    });

    it('is per scope', async () => {
      await failTimes(service, LOGIN_MAX_FAILURES);

      await expect(service.assertNotLocked('reset', EMAIL)).resolves.toBeUndefined();
    });

    it('consume() allows `max` calls per window, then refuses until the window passes', async () => {
      const results: boolean[] = [];
      for (let i = 0; i < 5; i++) results.push(await service.consume('forgot', EMAIL, 3, 3600));
      expect(results).toEqual([true, true, true, false, false]);

      jest.advanceTimersByTime(3601 * 1000);
      await expect(service.consume('forgot', EMAIL, 3, 3600)).resolves.toBe(true);
    });
  });

  it('caps the lock at 24 hours however high the escalation level is', async () => {
    const redis = fakeRedis();
    const realIncr = redis.incrWithTtl.bind(redis);
    redis.incrWithTtl = async (key: string, ttl: number) =>
      key.includes(':level:') ? 30 : realIncr(key, ttl);
    const service = new LoginBackoffService(redis as any);

    await failTimes(service, LOGIN_MAX_FAILURES);

    const error = await service.assertNotLocked('login', EMAIL).catch((e) => e);
    expect(error.getResponse().retryAfterSeconds).toBe(LOGIN_MAX_LOCK_SECONDS);
  });

  it('keeps the email out of the Redis keys', async () => {
    const redis = fakeRedis();
    const service = new LoginBackoffService(redis as any);

    await service.recordFailure('login', EMAIL);

    for (const key of redis.store.keys()) {
      expect(key).not.toContain('person');
      expect(key).not.toContain('@');
    }
  });

  it('falls back to memory when a Redis command throws', async () => {
    const redis = fakeRedis();
    redis.incrWithTtl = jest.fn().mockRejectedValue(new Error('READONLY'));
    const service = new LoginBackoffService(redis as any);

    await failTimes(service, LOGIN_MAX_FAILURES);

    await expect(service.assertNotLocked('login', EMAIL)).rejects.toThrow(HttpException);
  });
});

describe('LoginBackoffService password login (per email + IP)', () => {
  const VICTIM = 'victim@example.com';
  const ATTACKER_IP = '203.0.113.66';
  const VICTIM_IP = '198.51.100.7';

  let redis: ReturnType<typeof fakeRedis>;
  let service: LoginBackoffService;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    redis = fakeRedis();
    service = new LoginBackoffService(redis as any);
  });
  afterEach(() => jest.useRealTimers());

  const fail = async (email: string, ip: string, times: number) => {
    for (let i = 0; i < times; i++) await service.recordLoginFailure(email, ip);
  };
  const distinctIp = (i: number) => `10.1.${i}.1`;

  it('locks the attacking IP after 5 failures', async () => {
    await fail(VICTIM, ATTACKER_IP, 5);

    await expect(service.assertLoginAllowed(VICTIM, ATTACKER_IP)).rejects.toThrow(HttpException);
  });

  it('an attacker IP cannot lock the victim out from their own IP', async () => {
    await fail(VICTIM, ATTACKER_IP, 5);

    await expect(service.assertLoginAllowed(VICTIM, VICTIM_IP)).resolves.toBeUndefined();
    // and the attacker's lockout of other accounts is unaffected too
    await expect(
      service.assertLoginAllowed('other@example.com', ATTACKER_IP)
    ).resolves.toBeUndefined();
  });

  it('failures from different IPs do not add up to a pair lock', async () => {
    for (let i = 0; i < 10; i++) await fail(VICTIM, `198.51.100.${i}`, 1);

    await expect(service.assertLoginAllowed(VICTIM, VICTIM_IP)).resolves.toBeUndefined();
  });

  it('a success clears this pair counters', async () => {
    await fail(VICTIM, VICTIM_IP, 4);
    await service.recordLoginSuccess(VICTIM, VICTIM_IP);
    await fail(VICTIM, VICTIM_IP, 4);

    await expect(service.assertLoginAllowed(VICTIM, VICTIM_IP)).resolves.toBeUndefined();
  });

  describe('email-wide guard (distributed guessing only)', () => {
    it('locks the email for everybody at 50 failures from 20+ distinct IPs, for 15 minutes', async () => {
      for (let i = 0; i < 50; i++) await fail(VICTIM, distinctIp(i % 25), 1);

      const error = await service.assertLoginAllowed(VICTIM, VICTIM_IP).catch((e) => e);

      expect(error).toBeInstanceOf(HttpException);
      expect(error.getStatus()).toBe(429);
      expect(error.getResponse().retryAfterSeconds).toBeLessThanOrEqual(15 * 60);
      expect(error.getResponse().retryAfterSeconds).toBeGreaterThan(15 * 60 - 5);
    });

    it('a handful of IPs cannot lock the account, however many failures they make', async () => {
      for (let i = 0; i < 400; i++) await fail(VICTIM, distinctIp(i % 5), 1); // 5 IPs, 400 failures

      await expect(service.assertLoginAllowed(VICTIM, VICTIM_IP)).resolves.toBeUndefined();
    });

    it('even 19 distinct IPs with 200 failures do not lock; the 20th IP does', async () => {
      for (let i = 0; i < 200; i++) await fail(VICTIM, distinctIp(i % 19), 1);
      await expect(service.assertLoginAllowed(VICTIM, VICTIM_IP)).resolves.toBeUndefined();

      await fail(VICTIM, distinctIp(19), 1);

      await expect(service.assertLoginAllowed(VICTIM, VICTIM_IP)).rejects.toThrow(HttpException);
    });

    it('49 failures from 25 IPs do not lock (below the failure threshold)', async () => {
      for (let i = 0; i < 49; i++) await fail(VICTIM, distinctIp(i % 25), 1);

      await expect(service.assertLoginAllowed(VICTIM, VICTIM_IP)).resolves.toBeUndefined();
    });

    it('does not escalate: a second email-wide lock is again 15 minutes', async () => {
      const trigger = async () => {
        for (let i = 0; i < 50; i++) await fail(VICTIM, distinctIp(i % 25), 1);
      };
      await trigger();
      jest.advanceTimersByTime((15 * 60 + 1) * 1000);
      await expect(service.assertLoginAllowed(VICTIM, VICTIM_IP)).resolves.toBeUndefined();

      jest.advanceTimersByTime(2 * 60 * 60 * 1000); // fresh window
      await trigger();

      const error = await service.assertLoginAllowed(VICTIM, VICTIM_IP).catch((e) => e);
      expect(error.getResponse().retryAfterSeconds).toBeLessThanOrEqual(15 * 60);
    });

    it('forgets the per-IP markers when the email-wide lock resets the counters (the same IPs count again)', async () => {
      for (let i = 0; i < 50; i++) await fail(VICTIM, distinctIp(i % 25), 1);
      jest.advanceTimersByTime((15 * 60 + 1) * 1000); // lock over, still inside the 1 h marker window
      await expect(service.assertLoginAllowed(VICTIM, VICTIM_IP)).resolves.toBeUndefined();

      // the very same 25 IPs attack again: with stale markers they would count as "not new"
      for (let i = 0; i < 50; i++) await fail(VICTIM, distinctIp(i % 25), 1);

      await expect(service.assertLoginAllowed(VICTIM, VICTIM_IP)).rejects.toThrow(HttpException);
    });

    it('forgets the per-IP markers on clearLoginState as well', async () => {
      for (let i = 0; i < 40; i++) await fail(VICTIM, distinctIp(i % 25), 1);

      await service.clearLoginState(VICTIM);
      // the same 25 IPs again (50 failures): stale markers would hide them as "not new"
      for (let i = 0; i < 50; i++) await fail(VICTIM, distinctIp(i % 25), 1);

      await expect(service.assertLoginAllowed(VICTIM, VICTIM_IP)).rejects.toThrow(HttpException);
    });

    it('counts failures that arrive after the window as a new window', async () => {
      for (let i = 0; i < 40; i++) await fail(VICTIM, distinctIp(i % 25), 1);
      jest.advanceTimersByTime(61 * 60 * 1000);
      for (let i = 0; i < 40; i++) await fail(VICTIM, distinctIp(i % 25), 1);

      await expect(service.assertLoginAllowed(VICTIM, VICTIM_IP)).resolves.toBeUndefined();
    });
  });

  describe('clearLoginState (successful password reset)', () => {
    it('lifts a pair lock for every IP', async () => {
      await fail(VICTIM, ATTACKER_IP, 5);
      await fail(VICTIM, VICTIM_IP, 5);
      await expect(service.assertLoginAllowed(VICTIM, ATTACKER_IP)).rejects.toThrow(HttpException);
      await expect(service.assertLoginAllowed(VICTIM, VICTIM_IP)).rejects.toThrow(HttpException);

      await service.clearLoginState(VICTIM);

      await expect(service.assertLoginAllowed(VICTIM, ATTACKER_IP)).resolves.toBeUndefined();
      await expect(service.assertLoginAllowed(VICTIM, VICTIM_IP)).resolves.toBeUndefined();
    });

    it('lifts the email-wide lock too', async () => {
      for (let i = 0; i < 50; i++) await fail(VICTIM, distinctIp(i % 25), 1);
      await expect(service.assertLoginAllowed(VICTIM, VICTIM_IP)).rejects.toThrow(HttpException);

      await service.clearLoginState(VICTIM);

      await expect(service.assertLoginAllowed(VICTIM, VICTIM_IP)).resolves.toBeUndefined();
    });

    it('resets the failure counters, so the count starts from zero', async () => {
      await fail(VICTIM, VICTIM_IP, 4);

      await service.clearLoginState(VICTIM);
      await fail(VICTIM, VICTIM_IP, 4);

      await expect(service.assertLoginAllowed(VICTIM, VICTIM_IP)).resolves.toBeUndefined();
    });

    it('only touches that email', async () => {
      await fail('other@example.com', ATTACKER_IP, 5);

      await service.clearLoginState(VICTIM);

      await expect(service.assertLoginAllowed('other@example.com', ATTACKER_IP)).rejects.toThrow(
        HttpException
      );
    });

    it('works the same with Redis down (in-memory fallback)', async () => {
      redis.connected = false;
      await fail(VICTIM, ATTACKER_IP, 5);
      await expect(service.assertLoginAllowed(VICTIM, ATTACKER_IP)).rejects.toThrow(HttpException);

      await service.clearLoginState(VICTIM);

      await expect(service.assertLoginAllowed(VICTIM, ATTACKER_IP)).resolves.toBeUndefined();
    });
  });

  it('keeps email and IP out of the Redis keys', async () => {
    await fail(VICTIM, ATTACKER_IP, 5);

    for (const key of redis.store.keys()) {
      expect(key).not.toContain('victim');
      expect(key).not.toContain('203.0.113');
    }
  });
});
