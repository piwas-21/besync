import * as Sentry from '@sentry/node';
import { scrubEvent } from './scrub';

const DEFAULT_TRACES_SAMPLE_RATE = 0.1;

export function parseSampleRate(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === '') return DEFAULT_TRACES_SAMPLE_RATE;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 && n <= 1 ? n : DEFAULT_TRACES_SAMPLE_RATE;
}

/** Initialises Sentry only when SENTRY_DSN is set. Returns whether it is enabled. */
export function initMonitoring(env: NodeJS.ProcessEnv = process.env): boolean {
  const dsn = env.SENTRY_DSN?.trim();
  if (!dsn) return false;

  Sentry.init({
    dsn,
    environment: env.SENTRY_ENVIRONMENT || env.NODE_ENV || 'development',
    release: env.SENTRY_RELEASE || undefined,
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
    beforeSend: (event, hint) => scrubEvent(event, hint),
  });
  return true;
}
