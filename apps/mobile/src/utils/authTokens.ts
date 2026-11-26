/**
 * Auth token storage helpers.
 *
 * The short-lived access token and the rotating refresh token both live in the
 * platform secure store (expo-secure-store on native) through `storage`.
 */

import { storage } from './storage';
import { AUTH_TOKEN_KEY, REFRESH_TOKEN_KEY } from '../constants';

export interface TokenPair {
  token: string;
  /** Absent only if the server did not send one; the old refresh token is then kept. */
  refreshToken?: string;
}

export const getAccessToken = (): Promise<string | null> => storage.getItem(AUTH_TOKEN_KEY);

export const getRefreshToken = (): Promise<string | null> => storage.getItem(REFRESH_TOKEN_KEY);

export const saveTokens = async ({ token, refreshToken }: TokenPair): Promise<void> => {
  await storage.setItem(AUTH_TOKEN_KEY, token);
  if (refreshToken) {
    await storage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  }
};

export const clearTokens = async (): Promise<void> => {
  await storage.deleteItem(AUTH_TOKEN_KEY);
  await storage.deleteItem(REFRESH_TOKEN_KEY);
};
