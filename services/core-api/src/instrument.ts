/**
 * Sentry bootstrap. Must be the FIRST import in main.ts so instrumentation
 * can patch modules before they load. No-op unless SENTRY_DSN is set.
 */
import { initMonitoring } from './common/monitoring/init';

export const monitoringEnabled = initMonitoring();
