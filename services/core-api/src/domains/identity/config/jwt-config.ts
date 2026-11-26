/**
 * JWT / session configuration helpers.
 *
 * @module Identity/Config
 */

import { isProductionLike } from './runtime-env';

export const DEFAULT_ACCESS_TTL = '15m';
export const DEFAULT_REFRESH_TTL = '30d';
/** Absolute lifetime of a refresh-token family from the login that created it. */
export const DEFAULT_REFRESH_MAX_TTL = '90d';
/** How long a replaced refresh token stays retryable after its rotation (lost response). */
export const DEFAULT_LOST_RESPONSE_WINDOW = '24h';

const MIN_SECRET_BYTES = 32;

/** Substrings that mark a copied-from-the-example or otherwise guessable secret. */
const PLACEHOLDER_MARKERS = [
  'change-this',
  'change_this',
  'changeme',
  'change-me',
  'your-super-secret',
  'your-secret',
  'your_secret',
  'secret-key',
  'jwt-secret',
  'jwt_secret',
  'placeholder',
  'example',
  'default',
  'password',
  'test-secret',
];

const UNITS_IN_SECONDS: Record<string, number> = {
  s: 1,
  m: 60,
  h: 60 * 60,
  d: 24 * 60 * 60,
};

/**
 * Parse a duration such as `15m`, `12h`, `30d`, `90s` or a bare number of seconds.
 * Throws on anything else so a typo in the env fails at boot, not at first login.
 */
export function parseDurationSeconds(value: string | number): number {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0) {
      throw new Error(`Invalid duration: ${value}`);
    }
    return Math.floor(value);
  }
  const match = /^\s*(\d+)\s*([smhd])?\s*$/i.exec(value);
  if (!match) {
    throw new Error(`Invalid duration "${value}" (use e.g. 15m, 12h, 30d or seconds)`);
  }
  const amount = Number(match[1]);
  const seconds = amount * UNITS_IN_SECONDS[(match[2] ?? 's').toLowerCase()]!;
  if (seconds <= 0) {
    throw new Error(`Invalid duration "${value}"`);
  }
  return seconds;
}

/**
 * Refuse to run in production with a short or placeholder JWT secret.
 * Outside production only a warning-worthy secret is tolerated, never an empty one.
 */
export function assertJwtSecret(
  secret: string | undefined,
  nodeEnv: string | undefined,
): string {
  if (!secret) {
    throw new Error('JWT_SECRET is not configured');
  }
  if (!isProductionLike(nodeEnv)) {
    return secret;
  }
  if (Buffer.byteLength(secret, 'utf8') < MIN_SECRET_BYTES) {
    throw new Error(
      `JWT_SECRET must be at least ${MIN_SECRET_BYTES} bytes in production. ` +
        `Generate one with: node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`,
    );
  }
  const lowered = secret.toLowerCase();
  if (PLACEHOLDER_MARKERS.some((marker) => lowered.includes(marker))) {
    throw new Error('JWT_SECRET looks like a placeholder value; set a random secret in production');
  }
  return secret;
}
