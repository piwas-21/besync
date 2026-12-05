import { Logger } from '@nestjs/common';
import * as Sentry from '@sentry/node';

/** How long a startup failure waits for Sentry to deliver the report before exiting. */
export const STARTUP_FAILURE_FLUSH_MS = 2000;

export interface StartupFailureDeps {
  logger: Pick<Logger, 'error'>;
  monitoringEnabled: boolean;
  capture: (error: unknown) => void;
  flush: (timeoutMs: number) => Promise<unknown>;
  exit: (code: number) => void;
}

/**
 * Handles a rejected bootstrap(): logs it, reports it to Sentry when monitoring is on (flushed,
 * best effort) and always exits with code 1. Without this the rejection is unhandled, and once
 * Sentry has registered its `unhandledRejection` listener (default mode "warn") Node no longer
 * exits, which leaves a half-started process running.
 */
export async function handleStartupFailure(
  error: unknown,
  deps: StartupFailureDeps
): Promise<void> {
  const message = error instanceof Error ? error.message : String(error);
  const stack = error instanceof Error ? error.stack : undefined;
  deps.logger.error(`Startup failed: ${message}`, stack);
  if (deps.monitoringEnabled) {
    try {
      deps.capture(error);
      await deps.flush(STARTUP_FAILURE_FLUSH_MS);
    } catch {
      // Reporting is best effort; exiting is not.
    }
  }
  deps.exit(1);
}

export function defaultStartupFailureDeps(monitoringEnabled: boolean): StartupFailureDeps {
  return {
    logger: new Logger('Bootstrap'),
    monitoringEnabled,
    capture: (error) => Sentry.captureException(error),
    flush: (timeoutMs) => Sentry.flush(timeoutMs),
    exit: (code) => process.exit(code),
  };
}
