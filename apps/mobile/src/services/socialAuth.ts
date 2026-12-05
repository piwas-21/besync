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
import type { SocialNoncePurpose } from '../api/auth';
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
import { takeNonce } from './socialNonce';

export {
  NONCE_MAX_AGE_MS,
  NONCE_REFRESH_MS,
  prefetchSocialNonce,
  registerSocialNonceSurface,
  resetSocialNonceCache,
  setSocialNonceOwner,
} from './socialNonce';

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

/** The server nonce, else a local random one on web (the protocol requires it there). */
const nonceParams = (nonce: string | undefined, isWeb: boolean): Record<string, string> => {
  if (nonce) return { nonce };
  return isWeb ? { nonce: Crypto.randomUUID() } : {};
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
      ...nonceParams(nonce, isWeb),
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
