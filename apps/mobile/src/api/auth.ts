/**
 * BeSync Auth API Service
 * Authentication endpoints
 */

import apiClient from './client';
import { clearTokens, getAccessToken, getRefreshToken, saveTokens } from '../utils/authTokens';
import { getFreshAccessToken } from './tokenRefresh';
import { setLoggingOut } from './sessionEvents';

// Types
export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterData {
  email: string;
  password: string;
  phoneNumber?: string;
}

export interface SocialLoginData {
  provider: 'google' | 'apple';
  idToken: string;
  displayName?: string;
  /** Server-issued single-use nonce the provider put in the token (see getSocialNonce). */
  nonce?: string;
}

export type SocialNoncePurpose = 'login' | 'link' | 'delete';

export interface SocialNonceResponse {
  nonce: string;
  /** Seconds the nonce stays valid. */
  expiresIn: number;
}

export interface SocialAuthResponse {
  /** Short-lived access token (15 min) */
  token: string;
  /** Opaque rotating refresh token, kept in the secure store */
  refreshToken: string;
  user: User;
  isNewUser: boolean;
  provider: string;
}

export interface AuthResponse {
  /** Short-lived access token (15 min) */
  token: string;
  /** Opaque rotating refresh token, kept in the secure store */
  refreshToken: string;
  user: User;
  emailVerificationSent?: boolean;
}

export interface User {
  id: string;
  email: string;
  phoneNumber?: string;
  emailVerified: boolean;
  phoneVerified?: boolean;
  photoVerified?: boolean;
  soulIdVerified?: boolean;
  /**
   * False for an account created through Google / Apple that never set a password: deleting it
   * is confirmed with a fresh provider sign-in instead (see gdprApi.requestDeletion).
   */
  hasPassword?: boolean;
  createdAt?: string;
  lastLoginAt?: string;
}

/**
 * End this device's session on the server without racing its own chat socket.
 *
 * The server closes the user's sockets as soon as the revoke lands, and a socket that sees
 * 'io server disconnect' tries to refresh with the stored refresh token, which is exactly the
 * one being revoked. So: get a fresh access token first (the logout call needs it), clear the
 * stored tokens, flag the logout, and only then call the server with the captured tokens.
 * The tokens are cleared even when the call fails.
 */
const revokeOnServer = async (
  path: string,
  sendRefreshToken: boolean,
  rethrow: boolean,
): Promise<void> => {
  setLoggingOut(true);
  try {
    let accessToken: string | null;
    try {
      accessToken = await getFreshAccessToken();
    } catch {
      accessToken = await getAccessToken(); // offline / server error: try with what we have
    }
    const refreshToken = sendRefreshToken ? await getRefreshToken() : null;

    await clearTokens(); // before the server can disconnect the socket

    if (!accessToken) return; // nothing to revoke with
    await apiClient.post(path, refreshToken ? { refreshToken } : {}, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  } catch (error) {
    // Local clearing below is unconditional; only logout-everywhere reports a server failure
    if (rethrow) throw error;
  } finally {
    await clearTokens();
    setLoggingOut(false);
  }
};

// Auth API Functions
export const authApi = {
  /**
   * Login with email and password
   */
  login: async (credentials: LoginCredentials): Promise<AuthResponse> => {
    const response = await apiClient.post<AuthResponse>('/auth/login', credentials);

    await saveTokens(response.data);

    return response.data;
  },

  /**
   * Register new user
   */
  register: async (data: RegisterData): Promise<AuthResponse> => {
    const response = await apiClient.post<AuthResponse>('/auth/register', data);

    await saveTokens(response.data);

    return response.data;
  },

  /**
   * Social Login (Google / Apple)
   * Quality Gate: 5/5 competitors support this
   */
  socialLogin: async (data: SocialLoginData): Promise<SocialAuthResponse> => {
    const response = await apiClient.post<SocialAuthResponse>('/auth/social', data);

    await saveTokens(response.data);

    return response.data;
  },

  /**
   * Single-use nonce to pass to the provider before a sign-in, link or deletion confirmation, so a
   * stolen ID token cannot be replayed. Login is public; link and delete need the access token.
   */
  getSocialNonce: async (purpose: SocialNoncePurpose): Promise<SocialNonceResponse> => {
    const response = await apiClient.post<SocialNonceResponse>('/auth/social/nonce', { purpose });
    return response.data;
  },

  /**
   * Link a Google / Apple identity to the signed-in account (used when social login
   * refused to merge into an existing, unverified email account).
   */
  linkSocial: async (data: SocialLoginData): Promise<void> => {
    await apiClient.post('/auth/social/link', data);
  },

  /**
   * Logout - revoke this session on the server (refresh token + access token), then clear
   * the tokens locally even if the request fails.
   */
  logout: async (): Promise<void> => {
    // best effort: the local session is gone either way
    await revokeOnServer('/auth/logout', true, false);
  },

  /**
   * Log out everywhere - revoke every session of this account, then clear local tokens.
   */
  logoutAll: async (): Promise<void> => {
    // the caller must learn that the OTHER sessions were not revoked: server errors are rethrown
    await revokeOnServer('/auth/logout-all', false, true);
  },

  /**
   * Get current user profile
   */
  getCurrentUser: async (): Promise<User> => {
    const response = await apiClient.get<User>('/auth/me');
    return response.data;
  },

  /**
   * Request password reset
   */
  forgotPassword: async (email: string): Promise<void> => {
    await apiClient.post('/auth/forgot-password', { email });
  },

  /**
   * Check if a session may exist: an expired access token is fine while a refresh token
   * is stored (the client renews it on the first 401).
   */
  hasStoredToken: async (): Promise<boolean> => {
    const [token, refreshToken] = await Promise.all([getAccessToken(), getRefreshToken()]);
    return !!token || !!refreshToken;
  },
};

export default authApi;
