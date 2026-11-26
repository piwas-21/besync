/**
 * BeSync Auth API Service
 * Authentication endpoints
 */

import apiClient from './client';
import { clearTokens, getAccessToken, getRefreshToken, saveTokens } from '../utils/authTokens';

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
  createdAt?: string;
  lastLoginAt?: string;
}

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
    try {
      const refreshToken = await getRefreshToken();
      await apiClient.post('/auth/logout', refreshToken ? { refreshToken } : {});
    } catch {
      // Ignore logout errors
    } finally {
      await clearTokens();
    }
  },

  /**
   * Log out everywhere - revoke every session of this account, then clear local tokens.
   */
  logoutAll: async (): Promise<void> => {
    try {
      await apiClient.post('/auth/logout-all');
    } finally {
      await clearTokens();
    }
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
