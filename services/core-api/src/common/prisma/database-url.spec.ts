import { resolveDatabaseUrl } from './database-url';

describe('resolveDatabaseUrl dev fallback password', () => {
  it('includes POSTGRES_PASSWORD when set', () => {
    expect(resolveDatabaseUrl({ NODE_ENV: 'development', POSTGRES_PASSWORD: 'pw' })).toBe(
      'postgresql://besync:pw@localhost:5432/besync',
    );
  });
});

describe('resolveDatabaseUrl', () => {
  const url = 'postgresql://u:p@db.internal:5432/app';

  it('production: returns DATABASE_URL', () => {
    expect(resolveDatabaseUrl({ NODE_ENV: 'production', DATABASE_URL: url })).toBe(url);
  });

  it.each([undefined, '', 'prod', 'staging'])(
    'production-like (NODE_ENV=%p): missing DATABASE_URL fails startup',
    (nodeEnv) => {
      expect(() => resolveDatabaseUrl({ NODE_ENV: nodeEnv })).toThrow(/DATABASE_URL is not set/);
    },
  );

  it('production: blank DATABASE_URL fails and DEV_DATABASE_URL is ignored', () => {
    expect(() =>
      resolveDatabaseUrl({ NODE_ENV: 'production', DATABASE_URL: '  ', DEV_DATABASE_URL: url }),
    ).toThrow(/required in production/);
  });

  it('development: DATABASE_URL wins', () => {
    expect(
      resolveDatabaseUrl({ NODE_ENV: 'development', DATABASE_URL: url, DEV_DATABASE_URL: 'x' }),
    ).toBe(url);
  });

  it('development: falls back to DEV_DATABASE_URL', () => {
    expect(resolveDatabaseUrl({ NODE_ENV: 'development', DEV_DATABASE_URL: url })).toBe(url);
  });

  it('test: builds a localhost URL from POSTGRES_* variables', () => {
    expect(
      resolveDatabaseUrl({
        NODE_ENV: 'test',
        POSTGRES_USER: 'me',
        POSTGRES_PASSWORD: 'p@ss/word',
        POSTGRES_DB: 'mydb',
      }),
    ).toBe('postgresql://me:p%40ss%2Fword@localhost:5432/mydb');
  });

  it('development: with nothing set uses default user/db and no password', () => {
    expect(resolveDatabaseUrl({ NODE_ENV: 'development' })).toBe(
      'postgresql://besync@localhost:5432/besync',
    );
  });
});
