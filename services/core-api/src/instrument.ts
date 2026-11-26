/**
 * Sentry bootstrap. Must be the FIRST import in main.ts so instrumentation
 * can patch modules before they load. No-op unless SENTRY_DSN is set.
 */
// Side effect: loads .env.local / .env first, so every later import sees them
import './common/config/load-env-files';
import { initMonitoring } from './common/monitoring/init';

export const monitoringEnabled = initMonitoring();
