/**
 * BeSync Mobile App Constants
 * Environment configuration and app-wide constants
 */

import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { resolveDevApiUrl } from './devApiUrl';

/** Dev API URL: EXPO_PUBLIC_API_URL, web localhost, or the Expo host machine (physical devices). */
const getDevApiUrl = (): string =>
  resolveDevApiUrl({
    os: Platform.OS,
    hostUri: Constants.expoConfig?.hostUri ?? null,
    override: process.env.EXPO_PUBLIC_API_URL ?? null,
  });

// API Configuration
export const API_BASE_URL = __DEV__ 
  ? getDevApiUrl()
  : 'https://api.besync.app/api/v1';

// Auth Configuration
export const AUTH_TOKEN_KEY = 'besync_auth_token';
export const REFRESH_TOKEN_KEY = 'besync_refresh_token';

// Colours, spacing and type sizes live in src/design (useTheme); the old COLORS/SPACING/FONT_SIZES were removed in T-082.
