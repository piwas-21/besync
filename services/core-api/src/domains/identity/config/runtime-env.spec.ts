import { isProductionLike, parseTrustProxy, resolveCorsOrigins } from './runtime-env';

describe('isProductionLike', () => {
  it.each(['development', 'test', 'Development', ' TEST '])('is false for %p', (value) => {
    expect(isProductionLike(value)).toBe(false);
  });

  it.each([undefined, '', 'production', 'staging', 'prod', 'devel', 'local'])(
    'is true for %p (missing / unknown NODE_ENV behaves as production)',
    (value) => {
      expect(isProductionLike(value)).toBe(true);
    },
  );
});

describe('resolveCorsOrigins', () => {
  it('uses the local list in development', () => {
    expect(resolveCorsOrigins({ NODE_ENV: 'development' })).toContain('http://localhost:8081');
  });

  it('ignores CORS_ORIGINS in development', () => {
    expect(resolveCorsOrigins({ NODE_ENV: 'development', CORS_ORIGINS: 'https://x.test' })).not.toContain(
      'https://x.test',
    );
  });

  it('uses CORS_ORIGINS (trimmed) in production', () => {
    expect(
      resolveCorsOrigins({ NODE_ENV: 'production', CORS_ORIGINS: ' https://a.test , https://b.test,, ' }),
    ).toEqual(['https://a.test', 'https://b.test']);
  });

  it('defaults to https://besync.app in production, and never to localhost', () => {
    expect(resolveCorsOrigins({ NODE_ENV: 'production' })).toEqual(['https://besync.app']);
    expect(resolveCorsOrigins({ NODE_ENV: 'production', CORS_ORIGINS: ' ' })).toEqual(['https://besync.app']);
  });

  it('is strict when NODE_ENV is missing', () => {
    expect(resolveCorsOrigins({})).toEqual(['https://besync.app']);
  });
});

describe('parseTrustProxy', () => {
  it.each([undefined, '', '  ', 'false', 'FALSE', '0'])('%p -> false (default: do not trust X-Forwarded-For)', (value) => {
    expect(parseTrustProxy(value)).toBe(false);
  });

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
