/**
 * Crash/error reporting (Sentry). Disabled unless EXPO_PUBLIC_SENTRY_DSN is set.
 * GDPR: no default PII, auth data scrubbed, user context = id only.
 */

import * as Sentry from '@sentry/react-native';
import Constants from 'expo-constants';
import { scrubBreadcrumb, scrubEvent, scrubTransaction } from './monitoringScrub';

const DEFAULT_TRACES_SAMPLE_RATE = 0.1;

const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN?.trim();
let enabled = false;

function parseSampleRate(raw: string | undefined): number {
  if (!raw || raw.trim() === '') return DEFAULT_TRACES_SAMPLE_RATE;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 && n <= 1 ? n : DEFAULT_TRACES_SAMPLE_RATE;
}

export function initMonitoring(): boolean {
  if (!dsn || enabled) return enabled;

  const version = Constants.expoConfig?.version;
  Sentry.init({
    dsn,
    environment:
      process.env.EXPO_PUBLIC_SENTRY_ENVIRONMENT || (__DEV__ ? 'development' : 'production'),
    release: version ? `besync-mobile@${version}` : undefined,
    sendDefaultPii: false,
    tracesSampleRate: parseSampleRate(process.env.EXPO_PUBLIC_SENTRY_TRACES_SAMPLE_RATE),
    beforeSend: (event) => scrubEvent(event),
    beforeSendTransaction: (event) => scrubTransaction(event),
    beforeBreadcrumb: (breadcrumb) => scrubBreadcrumb(breadcrumb),
  });
  enabled = true;
  return true;
}

/** Attach only the user id (never email) to future events. */
export function setMonitoringUser(userId: string): void {
  if (enabled) Sentry.setUser({ id: userId });
}

export function clearMonitoringUser(): void {
  if (enabled) Sentry.setUser(null);
}

export function captureMonitoringError(error: unknown, componentStack?: string | null): void {
  if (!enabled) return;
  Sentry.captureException(error, {
    contexts: componentStack ? { react: { componentStack } } : undefined,
  });
}

/** Wraps the root component so native crashes/touch breadcrumbs are tracked when enabled. */
export function wrapRoot<P extends Record<string, unknown>>(
  component: React.ComponentType<P>,
): React.ComponentType<P> {
  return dsn ? Sentry.wrap(component) : component;
}
