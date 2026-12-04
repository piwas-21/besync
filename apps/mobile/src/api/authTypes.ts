/**
 * BeSync Auth API types
 */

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
