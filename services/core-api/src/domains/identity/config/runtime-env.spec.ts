import {
  isProductionLike,
  parseTrustProxy,
  resolveCorsOrigins,
  toFastifyTrustProxy,
  trustProxyWarning,
} from './runtime-env';

describe('isProductionLike', () => {
  it.each(['development', 'test', 'Development', ' TEST '])('is false for %p', (value) => {
    expect(isProductionLike(value)).toBe(false);
  });

  it.each([undefined, '', 'production', 'staging', 'prod', 'devel', 'local'])(
    'is true for %p (missing / unknown NODE_ENV behaves as production)',
    (value) => {
      expect(isProductionLike(value)).toBe(true);
    }
  );
});

describe('resolveCorsOrigins', () => {
  it('uses the loopback list only in development', () => {
    expect(resolveCorsOrigins({ NODE_ENV: 'development' })).toEqual([
      'http://localhost:3001',
      'http://localhost:8081',
      'http://localhost:8082',
      'http://localhost:19006',
    ]);
  });

  it('adds CORS_ORIGINS (trimmed, without duplicates) to the loopback list in development', () => {
    const origins = resolveCorsOrigins({
      NODE_ENV: 'development',
      CORS_ORIGINS: ' http://192.168.1.20:8081 , http://localhost:8081,, ',
    });
    expect(origins).toEqual([
      'http://localhost:3001',
      'http://localhost:8081',
      'http://localhost:8082',
      'http://localhost:19006',
      'http://192.168.1.20:8081',
    ]);
  });

  it('does not allow the Android emulator host unless it is configured', () => {
    expect(resolveCorsOrigins({ NODE_ENV: 'test' })).not.toContain('http://10.0.2.2:8081');
  });

  it('uses CORS_ORIGINS (trimmed) in production', () => {
    expect(
      resolveCorsOrigins({
        NODE_ENV: 'production',
        CORS_ORIGINS: ' https://a.test , https://b.test,, ',
      })
    ).toEqual(['https://a.test', 'https://b.test']);
  });

  it('defaults to https://besync.app in production, and never to localhost', () => {
    expect(resolveCorsOrigins({ NODE_ENV: 'production' })).toEqual(['https://besync.app']);
    expect(resolveCorsOrigins({ NODE_ENV: 'production', CORS_ORIGINS: ' ' })).toEqual([
      'https://besync.app',
    ]);
  });

  it('is strict when NODE_ENV is missing', () => {
    expect(resolveCorsOrigins({})).toEqual(['https://besync.app']);
  });
});

describe('trustProxyWarning', () => {
  it.each([
    [{ NODE_ENV: 'production' }],
    [{ NODE_ENV: 'production', TRUST_PROXY: 'false' }],
    [{ NODE_ENV: 'production', TRUST_PROXY: '0' }],
    [{}], // unset NODE_ENV behaves as production
    [{ NODE_ENV: 'staging', TRUST_PROXY: '' }],
  ])('warns in production-like env %j without TRUST_PROXY', (env) => {
    expect(trustProxyWarning(env as NodeJS.ProcessEnv)).toMatch(/TRUST_PROXY/);
  });

  it.each([
    [{ NODE_ENV: 'production', TRUST_PROXY: '1' }],
    [{ NODE_ENV: 'production', TRUST_PROXY: 'true' }],
    [{ NODE_ENV: 'production', TRUST_PROXY: '10.0.0.0/8' }],
    [{ NODE_ENV: 'development' }],
    [{ NODE_ENV: 'test' }],
  ])('does not warn for %j', (env) => {
    expect(trustProxyWarning(env as NodeJS.ProcessEnv)).toBeNull();
  });
});

describe('parseTrustProxy', () => {
  it.each([undefined, '', '  ', 'false', 'FALSE', '0'])(
    '%p -> false (default: do not trust X-Forwarded-For)',
    (value) => {
      expect(parseTrustProxy(value)).toBe(false);
    }
  );

  it('"true" -> true', () => {
    expect(parseTrustProxy('true')).toBe(true);
  });

  it('a number -> number of hops', () => {
    expect(parseTrustProxy('2')).toBe(2);
  });

  it('a list -> trusted addresses', () => {
    expect(parseTrustProxy('10.0.0.0/8, 172.16.0.0/12')).toEqual(['10.0.0.0/8', '172.16.0.0/12']);
  });
});

describe('toFastifyTrustProxy', () => {
  it('passes booleans and address lists through unchanged', () => {
    expect(toFastifyTrustProxy(false)).toBe(false);
    expect(toFastifyTrustProxy(true)).toBe(true);
    expect(toFastifyTrustProxy(['10.0.0.0/8'])).toEqual(['10.0.0.0/8']);
  });

  it('turns a hop count into a trust function (Fastify no longer accepts a bare number)', () => {
    const trust = toFastifyTrustProxy(2);
    expect(typeof trust).toBe('function');
    const fn = trust as (address: string, hop: number) => boolean;
    expect(fn('10.0.0.1', 0)).toBe(true);
    expect(fn('10.0.0.2', 1)).toBe(true);
    expect(fn('203.0.113.9', 2)).toBe(false);
  });
});
