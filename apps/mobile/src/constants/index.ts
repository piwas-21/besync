/**
 * BeSync Mobile App Constants
 * Environment configuration and app-wide constants
 */

import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * Get the appropriate API base URL for the current environment
 * - Web: localhost works directly
 * - Android Emulator: 10.0.2.2 maps to host localhost
 * - iOS Simulator: localhost works
 * - Physical Device: Use your machine's local IP
 */
const getDevApiUrl = (): string => {
  if (Platform.OS === 'web') {
    return 'http://localhost:3000/api/v1';
  }
  if (Platform.OS === 'android') {
    // Android emulator uses 10.0.2.2 to access host machine's localhost
    return 'http://10.0.2.2:3000/api/v1';
  }
  // iOS simulator can use localhost
  return 'http://localhost:3000/api/v1';
};

// API Configuration
export const API_BASE_URL = __DEV__ 
  ? getDevApiUrl()
  : 'https://api.besync.app/api/v1';

// App Info from Expo Constants
export const APP_NAME = Constants.expoConfig?.name ?? 'BeSync';
export const APP_VERSION = Constants.expoConfig?.version ?? '1.0.0';

// Auth Configuration
export const AUTH_TOKEN_KEY = 'besync_auth_token';
export const REFRESH_TOKEN_KEY = 'besync_refresh_token';

// Theme Colors (BeSync Brand)
export const COLORS = {
  // Primary - Indigo/Violet
  primary: '#6366F1',
  primaryLight: '#818CF8',
  primaryDark: '#4F46E5',
  
  // Accent - Cyan
  accent: '#06B6D4',
  accentLight: '#22D3EE',
  
  // Neutrals
  background: '#0F172A',
  surface: '#1E293B',
  surfaceLight: '#334155',
  
  // Text
  textPrimary: '#F8FAFC',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
  
  // Semantic
  success: '#10B981',
  warning: '#F59E0B',
  error: '#EF4444',
  
  // Borders
  border: '#334155',
  borderLight: '#475569',
} as const;

// Spacing
export const SPACING = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

// Font Sizes
export const FONT_SIZES = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 18,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;
