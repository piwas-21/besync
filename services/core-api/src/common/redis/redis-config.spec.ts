/**
 * Redis configuration: REDIS_URL decides cluster mode; production-like without it must not start.
 */

import {
  assertRedisConfigured,
  isRedisConfigured,
  redisRetryDelayMs,
  resolveRedisCommandTimeoutMs,
  resolveRedisUrl,
} from './redis-config';

const env = (values: Record<string, string | undefined>) => values as NodeJS.ProcessEnv;

describe('redis-config', () => {
  describe('resolveRedisUrl / isRedisConfigured', () => {
    it('returns the trimmed URL when set', () => {
      expect(resolveRedisUrl(env({ REDIS_URL: ' redis://redis:6379 ' }))).toBe(
        'redis://redis:6379'
      );
      expect(isRedisConfigured(env({ REDIS_URL: 'redis://redis:6379' }))).toBe(true);
    });

    it.each([undefined, '', '   '])('treats %j as not configured', (value) => {
      expect(resolveRedisUrl(env({ REDIS_URL: value }))).toBeUndefined();
      expect(isRedisConfigured(env({ REDIS_URL: value }))).toBe(false);
    });
  });

  describe('assertRedisConfigured', () => {
    it.each(['production', undefined, 'staging', 'prod', ''])(
      'refuses to start production-like (NODE_ENV=%j) without REDIS_URL, with a clear message',
      (nodeEnv) => {
        expect(() => assertRedisConfigured(env({ NODE_ENV: nodeEnv }))).toThrow(
          /REDIS_URL is required in production/
        );
      }
    );

    it('accepts production with REDIS_URL', () => {
      expect(() =>
        assertRedisConfigured(env({ NODE_ENV: 'production', REDIS_URL: 'redis://redis:6379' }))
      ).not.toThrow();
    });

    it.each(['development', 'test', 'TEST'])(
      'lets NODE_ENV=%s run without REDIS_URL (single instance)',
      (nodeEnv) => {
        expect(() => assertRedisConfigured(env({ NODE_ENV: nodeEnv }))).not.toThrow();
      }
    );
  });

  describe('redisRetryDelayMs', () => {
    it('production-like: retries forever with a capped backoff', () => {
      expect(redisRetryDelayMs(1, env({ NODE_ENV: 'production' }))).toBe(100);
      expect(redisRetryDelayMs(10, env({ NODE_ENV: 'production' }))).toBe(1000);
      expect(redisRetryDelayMs(10_000, env({ NODE_ENV: 'production' }))).toBe(3000);
      expect(redisRetryDelayMs(1_000, env({}))).toBe(3000);
    });

    it('development / test: gives up after 3 attempts', () => {
      expect(redisRetryDelayMs(3, env({ NODE_ENV: 'development' }))).toBe(300);
      expect(redisRetryDelayMs(4, env({ NODE_ENV: 'development' }))).toBeNull();
      expect(redisRetryDelayMs(4, env({ NODE_ENV: 'test' }))).toBeNull();
    });
  });

  describe('resolveRedisCommandTimeoutMs', () => {
    it('defaults to 2000 ms', () => {
      expect(resolveRedisCommandTimeoutMs(undefined)).toBe(2000);
    });

    it('reads a positive whole number', () => {
      expect(resolveRedisCommandTimeoutMs(' 500 ')).toBe(500);
    });

    it.each(['', '0', '-5', '1.5', 'soon'])('falls back to the default for %j', (value) => {
      expect(resolveRedisCommandTimeoutMs(value)).toBe(2000);
    });
  });
});
