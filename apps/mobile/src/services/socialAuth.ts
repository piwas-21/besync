/**
 * Social sign-in with Google and Apple: obtains a provider ID token for the backend.
 *
 * The backend (POST /auth/social, POST /auth/social/link, POST /gdpr/delete) verifies the ID token
 * itself and burns it after one use. The app prefetches a server-issued nonce from
 * POST /auth/social/nonce (purpose login, link or delete) when a sign-in surface mounts
 * (prefetchSocialNonce), so the click never waits on the network and web popups are not blocked.
 * The nonce goes to the provider (Google extraParams.nonce, Apple signInAsync nonce) and back on
 * the credential so the server can check it. If none is ready the sign-in continues without one
 * (older backends accept that); Google on web still sends a local random nonce, as the protocol
 * requires one. Every sign-in function resolves `null` when the user cancels and throws for a
 * real failure (mapped to copy by socialAuthErrors.ts).
 *
 * Both providers are optional: without EXPO_PUBLIC_GOOGLE_* client ids Google is hidden, and
 * Apple is only offered on iOS devices that support it. The app runs unchanged without them.
 */

import { Platform } from 'react-native';
import * as Application from 'expo-application';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as AuthSession from 'expo-auth-session';
import { discovery as googleDiscovery } from 'expo-auth-session/providers/google';
import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { authApi, type SocialNoncePurpose } from '../api/auth';
import {
  appleDisplayName,
  GOOGLE_REDIRECT_PATH,
  GoogleClientIds,
  googleReversedClientId,
  isAppleAvailableFor,
  isGoogleConfiguredFor,
  pickGoogleClientId,
} from './socialAuthConfig';
import { SocialAuthError, type SocialProviderName } from './socialAuthErrors';

// Closes the auth popup on web after the redirect; a no-op on native.
WebBrowser.maybeCompleteAuthSession();

export interface SocialCredential {
  provider: SocialProviderName;
  /** Fresh ID token (Google) or identity token (Apple) for the backend. */
  idToken: string;
  /** Apple only sends the name on the very first authorisation. */
  displayName?: string;
  /** Server-issued nonce the provider bound into the token; absent when the nonce request failed. */
  nonce?: string;
}

/** A cached nonce is dropped (and refetched) after this long; the server keeps it for 5 minutes, so a taken nonce has 2 minutes left. */
export const NONCE_MAX_AGE_MS = 3 * 60 * 1000;

interface CachedNonce {
  nonce: string;
  fetchedAt: number;
}

/**
 * Link and delete nonces are bound to the signed-in user on the server, so they are cached per
 * (purpose, user); login nonces are anonymous. AuthContext tells us who is signed in.
 */
let nonceOwner: string | null = null;
/** How often a mounted sign-in surface refreshes its nonce (well inside the max age). */
export const NONCE_REFRESH_MS = 60 * 1000;

const nonceKey = (purpose: SocialNoncePurpose): string =>
  purpose === 'login' ? 'login' : `${purpose}:${nonceOwner ?? ''}`;

const nonceCache = new Map<string, CachedNonce>();
const nonceInFlight = new Map<string, Promise<void>>();
/** Live sign-in surfaces per purpose; an owner change refills only purposes with a count above zero. */
const registeredPurposes = new Map<SocialNoncePurpose, number>();

/**
 * Registers a mounted sign-in surface for `purpose` (ref-counted) and returns its unregister
 * function (call it on unmount; calling it twice is harmless).
 */
export const registerSocialNonceSurface = (purpose: SocialNoncePurpose): (() => void) => {
  registeredPurposes.set(purpose, (registeredPurposes.get(purpose) ?? 0) + 1);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const left = (registeredPurposes.get(purpose) ?? 0) - 1;
    if (left > 0) registeredPurposes.set(purpose, left);
    else registeredPurposes.delete(purpose);
  };
};

/** Sets the signed-in user id (null when signed out); drops every user-bound nonce on a change. */
export const setSocialNonceOwner = (userId: string | null): void => {
  if (userId === nonceOwner) return;
  nonceOwner = userId;
  for (const key of [...nonceCache.keys()]) if (key !== 'login') nonceCache.delete(key);
  for (const key of [...nonceInFlight.keys()]) if (key !== 'login') nonceInFlight.delete(key);
  // A mounted surface must not wait for its next tick to have a nonce for the new user.
  if (userId === null) return;
  for (const purpose of [...registeredPurposes.keys()]) if (purpose !== 'login') void prefetchSocialNonce(purpose);
};

/**
 * Fetches a server nonce ahead of the click (call it when a sign-in surface mounts, and again
 * periodically): the click handler must reach the provider without awaiting the network, or web
 * browsers block the popup. A fresh cached nonce or a request in flight makes this a no-op; a
 * failed request is swallowed (sign-in then goes on without a server nonce). A response that
 * arrives after the signed-in user changed is discarded.
 */
export const prefetchSocialNonce = (purpose: SocialNoncePurpose): Promise<void> => {
  const key = nonceKey(purpose);
  const cached = nonceCache.get(key);
  if (cached && Date.now() - cached.fetchedAt < NONCE_MAX_AGE_MS) return Promise.resolve();
  const pending = nonceInFlight.get(key);
  if (pending) return pending;
  const request: Promise<void> = authApi
    .getSocialNonce(purpose)
    .then(({ nonce }) => {
      if (typeof nonce === 'string' && nonce.length > 0 && nonceKey(purpose) === key) {
        nonceCache.set(key, { nonce, fetchedAt: Date.now() });
      }
    })
    .catch(() => undefined)
    .finally(() => {
      if (nonceInFlight.get(key) === request) nonceInFlight.delete(key);
    });
  nonceInFlight.set(key, request);
  return request;
};

/** Synchronously takes the ready nonce (single use) and starts fetching the next one. */
const takeNonce = (purpose: SocialNoncePurpose): string | undefined => {
  const key = nonceKey(purpose);
  const cached = nonceCache.get(key);
  nonceCache.delete(key);
  void prefetchSocialNonce(purpose);
  if (!cached || Date.now() - cached.fetchedAt >= NONCE_MAX_AGE_MS) return undefined;
  return cached.nonce;
};

/** Test helper: forget cached nonces and the signed-in user. */
export const resetSocialNonceCache = (): void => {
  nonceCache.clear();
  nonceInFlight.clear();
  registeredPurposes.clear();
  nonceOwner = null;
};


// Literal property access: Expo only inlines EXPO_PUBLIC_* values it can see statically.
const googleClientIds = (): GoogleClientIds => ({
  ios: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
  android: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID,
  web: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
});

/** True when the Google client id for this platform is set. */
export const isGoogleConfigured = (): boolean =>
  isGoogleConfiguredFor(Platform.OS, googleClientIds());

/** True on iOS when the OS supports Sign in with Apple. Never throws. */
export const isAppleAvailable = async (): Promise<boolean> => {
  if (Platform.OS !== 'ios') return false;
  try {
    return isAppleAvailableFor(Platform.OS, await AppleAuthentication.isAvailableAsync());
  } catch {
    return false;
  }
};

const googleRedirectUri = (clientId: string): string => {
  if (Platform.OS === 'ios') {
    const scheme = googleReversedClientId(clientId);
    if (!scheme) {
      throw new SocialAuthError(
        'GOOGLE_BAD_CLIENT_ID',
        'EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID must end in .apps.googleusercontent.com',
      );
    }
    return `${scheme}:${GOOGLE_REDIRECT_PATH}`;
  }
  if (Platform.OS === 'android') {
    return `${Application.applicationId}:${GOOGLE_REDIRECT_PATH}`;
  }
  return AuthSession.makeRedirectUri();
};

/**
 * Google ID token through the system browser. Native uses the installed-app authorization-code flow
 * with PKCE (no client secret) and reads the ID token from the code exchange; web asks for the ID
 * token directly and needs a nonce by protocol: the server nonce, else a local random one (not
 * reported on the credential, so the server does not try to verify it).
 */
export const signInWithGoogle = async (
  purpose: SocialNoncePurpose = 'login',
): Promise<SocialCredential | null> => {
  const clientId = pickGoogleClientId(Platform.OS, googleClientIds());
  if (!clientId) {
    throw new SocialAuthError('GOOGLE_NOT_CONFIGURED', 'Google sign-in is not configured');
  }
  const redirectUri = googleRedirectUri(clientId);
  const isWeb = Platform.OS === 'web';
  const nonce = takeNonce(purpose);

  const request = new AuthSession.AuthRequest({
    clientId,
    redirectUri,
    scopes: ['openid', 'profile', 'email'],
    responseType: isWeb ? AuthSession.ResponseType.IdToken : AuthSession.ResponseType.Code,
    usePKCE: !isWeb,
    extraParams: {
      prompt: 'select_account',
      ...(nonce ? { nonce } : isWeb ? { nonce: Crypto.randomUUID() } : {}),
    },
  });

  const result = await request.promptAsync(googleDiscovery);
  if (result.type === 'cancel' || result.type === 'dismiss') return null;
  if (result.type !== 'success') {
    throw new SocialAuthError('GOOGLE_AUTH_FAILED', 'Google sign-in failed');
  }

  let idToken: string | undefined | null = result.params.id_token;
  if (!idToken && result.params.code) {
    const tokens = await AuthSession.exchangeCodeAsync(
      {
        clientId,
        redirectUri,
        code: result.params.code,
        extraParams: request.codeVerifier ? { code_verifier: request.codeVerifier } : {},
      },
      googleDiscovery,
    );
    idToken = tokens.idToken;
  }
  if (!idToken) {
    throw new SocialAuthError('GOOGLE_NO_ID_TOKEN', 'Google did not return an ID token');
  }
  return { provider: 'google', idToken, ...(nonce ? { nonce } : {}) };
};

/** Apple identity token through the native sheet (iOS only). */
export const signInWithApple = async (
  purpose: SocialNoncePurpose = 'login',
): Promise<SocialCredential | null> => {
  try {
    const nonce = takeNonce(purpose);
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
      ],
      ...(nonce ? { nonce } : {}),
    });
    if (!credential.identityToken) {
      throw new SocialAuthError('APPLE_NO_TOKEN', 'Apple did not return an identity token');
    }
    return {
      provider: 'apple',
      idToken: credential.identityToken,
      displayName: appleDisplayName(credential.fullName),
      ...(nonce ? { nonce } : {}),
    };
  } catch (error) {
    if ((error as { code?: unknown } | null)?.code === 'ERR_REQUEST_CANCELED') return null;
    throw error;
  }
};

/** Runs the provider's flow. */
export const signInWithProvider = (
  provider: SocialProviderName,
  purpose: SocialNoncePurpose = 'login',
): Promise<SocialCredential | null> =>
  provider === 'google' ? signInWithGoogle(purpose) : signInWithApple(purpose);
