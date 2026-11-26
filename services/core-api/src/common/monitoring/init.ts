import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as Sentry from '@sentry/node';
import { scrubEvent } from './scrub';

const DEFAULT_TRACES_SAMPLE_RATE = 0.1;

export function parseSampleRate(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === '') return DEFAULT_TRACES_SAMPLE_RATE;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 && n <= 1 ? n : DEFAULT_TRACES_SAMPLE_RATE;
}

const RELEASE_NAME = 'besync-core-api';

/** Version from package.json in the working directory (the image keeps it next to dist/). */
function readPackageVersion(): string | undefined {
  try {
    const pkg = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')) as {
      version?: unknown;
    };
    return typeof pkg.version === 'string' && pkg.version ? pkg.version : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Release tag for error reports: `SENTRY_RELEASE` when set, else `besync-core-api@<GIT_SHA>` (the
 * commit, set by the build or deploy pipeline), else `besync-core-api@<package version>`.
 */
export function resolveRelease(
  env: NodeJS.ProcessEnv = process.env,
  readVersion: () => string | undefined = readPackageVersion
): string | undefined {
  const explicit = env.SENTRY_RELEASE?.trim();
  if (explicit) return explicit;
  const sha = env.GIT_SHA?.trim();
  if (sha) return `${RELEASE_NAME}@${sha}`;
  const version = readVersion();
  return version ? `${RELEASE_NAME}@${version}` : undefined;
}

/** Initialises Sentry only when SENTRY_DSN is set. Returns whether it is enabled. */
export function initMonitoring(env: NodeJS.ProcessEnv = process.env): boolean {
  const dsn = env.SENTRY_DSN?.trim();
  if (!dsn) return false;

  Sentry.init({
    dsn,
    environment: env.SENTRY_ENVIRONMENT || env.NODE_ENV || 'development',
    release: resolveRelease(env),
    // @sentry/node v11 replaced `sendDefaultPii` with `dataCollection`, whose defaults are
    // permissive. Switch every PII-bearing category off (beforeSend scrubs as a second layer).
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
      queues: false,
      stackFrameVariables: false,
    },
    tracesSampleRate: parseSampleRate(env.SENTRY_TRACES_SAMPLE_RATE),
    beforeSend: (event) => scrubEvent(event),
  });
  return true;
}
