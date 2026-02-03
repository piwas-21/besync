/**
 * BeSync Auth API Service
 * Authentication endpoints
 */

import apiClient from './client';
import * as SecureStore from 'expo-secure-store';
import { AUTH_TOKEN_KEY, REFRESH_TOKEN_KEY } from '../constants';

// Types
export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterData {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  birthDate?: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: User;
}

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  isVerified: boolean;
  profileComplete?: boolean;
}

// Auth API Functions
export const authApi = {
  /**
   * Login with email and password
   */
  login: async (credentials: LoginCredentials): Promise<AuthResponse> => {
    const response = await apiClient.post<AuthResponse>('/auth/login', credentials);
    
    // Store tokens
    await SecureStore.setItemAsync(AUTH_TOKEN_KEY, response.data.accessToken);
    await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, response.data.refreshToken);
    
    return response.data;
  },

  /**
   * Register new user
   */
  register: async (data: RegisterData): Promise<AuthResponse> => {
    const response = await apiClient.post<AuthResponse>('/auth/register', data);
    
    // Store tokens
    await SecureStore.setItemAsync(AUTH_TOKEN_KEY, response.data.accessToken);
    await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, response.data.refreshToken);
    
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
      await SecureStore.deleteItemAsync(AUTH_TOKEN_KEY);
      await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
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
    const token = await SecureStore.getItemAsync(AUTH_TOKEN_KEY);
    return !!token;
  },
};

export default authApi;
