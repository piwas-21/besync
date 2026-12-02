/**
 * Minimum supported app version (forced update), read once at boot.
 *
 * `MIN_SUPPORTED_APP_VERSION` (semver; unset or blank = enforcement off) with optional
 * per-platform overrides `MIN_SUPPORTED_APP_VERSION_IOS` / `MIN_SUPPORTED_APP_VERSION_ANDROID`.
 * An invalid value stops a production-like boot with a clear error; in development/test it is
 * logged and that value is ignored.
 *
 * @module Common/AppVersion
 */

import { Logger } from '@nestjs/common';
import { isProductionLike } from '../../domains/identity/config/runtime-env';
import { ParsedVersion, parseVersion } from './app-version';

export interface MinVersion {
  /** The configured text (trimmed), echoed to clients as `minVersion`. */
  readonly text: string;
  readonly parsed: ParsedVersion;
}

export interface AppVersionConfig {
  readonly default?: MinVersion;
  readonly ios?: MinVersion;
  readonly android?: MinVersion;
}

const VARIABLES = [
  ['default', 'MIN_SUPPORTED_APP_VERSION'],
  ['ios', 'MIN_SUPPORTED_APP_VERSION_IOS'],
  ['android', 'MIN_SUPPORTED_APP_VERSION_ANDROID'],
] as const;

/**
 * Reads the three variables. Throws on an invalid value when `NODE_ENV` is production-like;
 * otherwise warns and leaves that value out.
 */
export function resolveAppVersionConfig(
  env: NodeJS.ProcessEnv,
  logger: Pick<Logger, 'warn'> = new Logger('AppVersion')
): AppVersionConfig {
  const productionLike = isProductionLike(env.NODE_ENV);
  let config: AppVersionConfig = {};
  for (const [key, name] of VARIABLES) {
    const text = (env[name] ?? '').trim();
    if (text.length === 0) continue;
    const parsed = parseVersion(text);
    if (parsed) {
      config = { ...config, [key]: { text, parsed } };
      continue;
    }
    const problem = `${name} must be a version like 1.4.0 (got "${text.slice(0, 40)}")`;
    if (productionLike) {
      throw new Error(`${problem}. Fix it or unset it to turn forced updates off.`);
    }
    logger.warn(`${problem}; ignored, forced update is off for it.`);
  }
  return config;
}
