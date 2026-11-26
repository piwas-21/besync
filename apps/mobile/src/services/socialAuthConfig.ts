/**
 * Pure configuration helpers for Google / Apple sign-in (no native modules, unit-testable).
 *
 * The actual flows live in socialAuth.ts; this file only decides WHICH client id applies on a
 * platform, whether a provider is usable, and what the Google redirect scheme looks like.
 */

export interface GoogleClientIds {
  ios?: string;
  android?: string;
  web?: string;
}

/** A trimmed, non-empty client id, or undefined (unset / blank env var). */
export const normalizeClientId = (value: string | undefined | null): string | undefined => {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return trimmed.length > 0 ? trimmed : undefined;
};

/** The Google OAuth client id for this platform; undefined when that platform's var is unset. */
export const pickGoogleClientId = (
  platform: string,
  ids: GoogleClientIds,
): string | undefined => {
  if (platform === 'ios') return normalizeClientId(ids.ios);
  if (platform === 'android') return normalizeClientId(ids.android);
  if (platform === 'web') return normalizeClientId(ids.web);
  return undefined;
};

/** Google sign-in is offered only when the client id for the current platform is set. */
export const isGoogleConfiguredFor = (platform: string, ids: GoogleClientIds): boolean =>
  pickGoogleClientId(platform, ids) !== undefined;

/**
 * Apple sign-in is offered on iOS only, and only when the OS reports support
 * (`AppleAuthentication.isAvailableAsync()`), as the App Store guidelines require.
 */
export const isAppleAvailableFor = (platform: string, osSupportsApple: boolean): boolean =>
  platform === 'ios' && osSupportsApple;

const GOOGLE_CLIENT_ID_SUFFIX = '.apps.googleusercontent.com';

/**
 * Redirect scheme of a Google iOS client: the client id with its parts reversed, for example
 * `123-abc.apps.googleusercontent.com` -> `com.googleusercontent.apps.123-abc`. Returns
 * undefined for an id that does not end in `.apps.googleusercontent.com`.
 */
export const googleReversedClientId = (clientId: string): string | undefined => {
  const trimmed = clientId.trim();
  if (!trimmed.endsWith(GOOGLE_CLIENT_ID_SUFFIX)) return undefined;
  const prefix = trimmed.slice(0, -GOOGLE_CLIENT_ID_SUFFIX.length);
  return prefix.length > 0 ? `com.googleusercontent.apps.${prefix}` : undefined;
};

/** The path part Google's installed-app flow redirects to. */
export const GOOGLE_REDIRECT_PATH = '/oauthredirect';

/** Joins Apple's name parts; undefined when Apple sent none (every sign-in after the first). */
export const appleDisplayName = (
  fullName: { givenName?: string | null; familyName?: string | null } | null | undefined,
): string | undefined => {
  const name = [fullName?.givenName, fullName?.familyName]
    .filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
    .join(' ');
  return name.length > 0 ? name : undefined;
};
