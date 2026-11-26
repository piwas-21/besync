/**
 * App version helpers: numeric `major.minor.patch` parsing and comparison.
 *
 * Pre-release and build tags are ignored (`1.2.0-beta.1` counts as `1.2.0`); a missing minor or
 * patch counts as 0 (`1.4` is `1.4.0`). No dependency on the `semver` package on purpose.
 *
 * @module Common/AppVersion
 */

export type ParsedVersion = readonly [major: number, minor: number, patch: number];

/** Longest version string that is looked at; anything longer is not a version. */
const MAX_VERSION_LENGTH = 64;

const VERSION_PATTERN = /^v?(\d{1,9})(?:\.(\d{1,9}))?(?:\.(\d{1,9}))?(?:[-+][0-9A-Za-z.+-]*)?$/;

/** Parses a version string, or returns null when it is not one (never throws). */
export function parseVersion(raw: unknown): ParsedVersion | null {
  if (typeof raw !== 'string') return null;
  const text = raw.trim();
  if (text.length === 0 || text.length > MAX_VERSION_LENGTH) return null;
  const match = VERSION_PATTERN.exec(text);
  if (!match) return null;
  return [Number(match[1]), Number(match[2] ?? 0), Number(match[3] ?? 0)];
}

/** Negative when `a` is lower than `b`, 0 when equal, positive when higher. */
export function compareVersions(a: ParsedVersion, b: ParsedVersion): number {
  if (a[0] !== b[0]) return a[0] < b[0] ? -1 : 1;
  if (a[1] !== b[1]) return a[1] < b[1] ? -1 : 1;
  if (a[2] !== b[2]) return a[2] < b[2] ? -1 : 1;
  return 0;
}
