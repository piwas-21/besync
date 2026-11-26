/**
 * Resolves the PostgreSQL connection string.
 *
 * Production-like (NODE_ENV not exactly development/test, so unset counts too):
 * DATABASE_URL is mandatory; a missing value stops startup with a clear error.
 * Development/test: DATABASE_URL, else DEV_DATABASE_URL, else a localhost URL built
 * from POSTGRES_USER / POSTGRES_PASSWORD / POSTGRES_DB (the docker-compose variables).
 * No credential literal lives in the source.
 */

import { isProductionLike } from '../../domains/identity/config/runtime-env';

const DEV_DEFAULT_USER = 'besync';
const DEV_DEFAULT_DB = 'besync';

function clean(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export function resolveDatabaseUrl(env: NodeJS.ProcessEnv): string {
  const explicit = clean(env.DATABASE_URL);
  if (isProductionLike(env.NODE_ENV)) {
    if (!explicit) {
      throw new Error(
        'DATABASE_URL is not set. It is required in production (NODE_ENV is "' +
          (env.NODE_ENV ?? '') +
          '"; anything other than development/test counts as production). ' +
          'Set DATABASE_URL to the PostgreSQL connection string.',
      );
    }
    return explicit;
  }

  const devUrl = explicit ?? clean(env.DEV_DATABASE_URL);
  if (devUrl) return devUrl;

  const user = encodeURIComponent(clean(env.POSTGRES_USER) ?? DEV_DEFAULT_USER);
  const password = clean(env.POSTGRES_PASSWORD);
  const database = encodeURIComponent(clean(env.POSTGRES_DB) ?? DEV_DEFAULT_DB);
  const credentials = password ? `${user}:${encodeURIComponent(password)}` : user;
  return `postgresql://${credentials}@localhost:5432/${database}`;
}
