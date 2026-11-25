/**
 * BeSync Auth API Service
 * Authentication endpoints
 */

import apiClient from './client';
import { storage } from '../utils/storage';
import { AUTH_TOKEN_KEY } from '../constants';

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
  token: string;
  user: User;
  isNewUser: boolean;
  provider: string;
}

export interface AuthResponse {
  token: string;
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
    
    // Store token (backend uses single JWT)
    await storage.setItem(AUTH_TOKEN_KEY, response.data.token);
    
    return response.data;
  },

  /**
   * Register new user
   */
  register: async (data: RegisterData): Promise<AuthResponse> => {
    const response = await apiClient.post<AuthResponse>('/auth/register', data);
    
    // Store token (backend uses single JWT)
    await storage.setItem(AUTH_TOKEN_KEY, response.data.token);
    
    return response.data;
  },

  /**
   * Social Login (Google / Apple)
   * Quality Gate: 5/5 competitors support this
   */
  socialLogin: async (data: SocialLoginData): Promise<SocialAuthResponse> => {
    const response = await apiClient.post<SocialAuthResponse>('/auth/social', data);
    
    // Store token
    await storage.setItem(AUTH_TOKEN_KEY, response.data.token);
    
    return response.data;
  },

  /**
   * Logout - clear tokens
   */
  logout: async (): Promise<void> => {
    try {
      await apiClient.post('/auth/logout');
    } catch {
      // Ignore logout errors
    } finally {
      await storage.deleteItem(AUTH_TOKEN_KEY);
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
   * Check if user has valid token stored
   */
  hasStoredToken: async (): Promise<boolean> => {
    const token = await storage.getItem(AUTH_TOKEN_KEY);
    return !!token;
  },
};

export default authApi;
