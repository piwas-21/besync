/**
 * Social sign-in with Google and Apple: obtains a provider ID token for the backend.
 *
 * The backend (POST /auth/social, POST /auth/social/link, POST /gdpr/delete) verifies the ID token
 * itself. It has no nonce check, so none is generated for Apple; the Google web flow still needs
 * one by protocol (expo-crypto). Every sign-in function resolves `null` when the user cancels and
 * throws for a real failure (mapped to copy by socialAuthErrors.ts).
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
import {
  appleDisplayName,
  GOOGLE_REDIRECT_PATH,
  GoogleClientIds,
  googleReversedClientId,
  isAppleAvailableFor,
  isGoogleConfiguredFor,
  pickGoogleClientId,
} from './socialAuthConfig';
import type { SocialProviderName } from './socialAuthErrors';

// Closes the auth popup on web after the redirect; a no-op on native.
WebBrowser.maybeCompleteAuthSession();

export interface SocialCredential {
  provider: SocialProviderName;
  /** Fresh ID token (Google) or identity token (Apple) for the backend. */
  idToken: string;
  /** Apple only sends the name on the very first authorisation. */
  displayName?: string;
}

/** A provider step that failed (not a cancel). `code` lets the error mapper tell it from a network error. */
export class SocialAuthError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'SocialAuthError';
    this.code = code;
  }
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

/**
 * Google ID token through the system browser. Native uses the installed-app authorization-code flow
 * with PKCE (no client secret) and reads the ID token from the code exchange; web asks for the ID
 * token directly with a random nonce.
 */
export const signInWithGoogle = async (): Promise<SocialCredential | null> => {
  const clientId = pickGoogleClientId(Platform.OS, googleClientIds());
  if (!clientId) {
    throw new SocialAuthError('GOOGLE_NOT_CONFIGURED', 'Google sign-in is not configured');
  }
  const redirectUri = googleRedirectUri(clientId);
  const isWeb = Platform.OS === 'web';

  const request = new AuthSession.AuthRequest({
    clientId,
    redirectUri,
    scopes: ['openid', 'profile', 'email'],
    responseType: isWeb ? AuthSession.ResponseType.IdToken : AuthSession.ResponseType.Code,
    usePKCE: !isWeb,
    extraParams: {
      prompt: 'select_account',
      ...(isWeb ? { nonce: Crypto.randomUUID() } : {}),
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
  return { provider: 'google', idToken };
};

/** Apple identity token through the native sheet (iOS only). */
export const signInWithApple = async (): Promise<SocialCredential | null> => {
  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
      ],
    });
    if (!credential.identityToken) {
      throw new SocialAuthError('APPLE_NO_TOKEN', 'Apple did not return an identity token');
    }
    return {
      provider: 'apple',
      idToken: credential.identityToken,
      displayName: appleDisplayName(credential.fullName),
    };
  } catch (error) {
    if ((error as { code?: unknown } | null)?.code === 'ERR_REQUEST_CANCELED') return null;
    throw error;
  }
};

/** Runs the provider's flow. */
export const signInWithProvider = (provider: SocialProviderName): Promise<SocialCredential | null> =>
  provider === 'google' ? signInWithGoogle() : signInWithApple();
