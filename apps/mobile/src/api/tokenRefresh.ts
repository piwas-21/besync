/**
 * Access token refresh (single-flight), shared by the REST client and the chat socket.
 *
 * Kept free of imports from the client / socket modules so they can both use it without
 * an import cycle.
 */

import axios from 'axios';
import { Platform } from 'react-native';
import { API_BASE_URL } from '../constants';
import { appInfoHeaders, isUpdateRequiredResponse, markUpdateRequired } from './appVersion';
import { getAccessToken, getRefreshToken, saveTokens } from '../utils/authTokens';
import { trimTrailing } from '../utils/trimTrailing';

/** Refresh when the access token has less than this left. */
export const EXPIRY_SKEW_MS = 60_000;

const REFRESH_LOCK_NAME = 'besync-refresh';

export class NoRefreshTokenError extends Error {
  constructor() {
    super('No refresh token stored');
    this.name = 'NoRefreshTokenError';
  }
}

/** The refresh was refused by the server (as opposed to a network error / 5xx). */
export const isRefreshRejected = (error: unknown): boolean => {
  if (error instanceof NoRefreshTokenError) return true;
  if (!axios.isAxiosError(error)) return false;
  const status = error.response?.status;
  // 426 + APP_UPDATE_REQUIRED is "this build is too old", not "the session is over": keep the
  // tokens (the blocking screen handles it). A bare 426 (proxy) keeps the plain 4xx handling.
  if (isUpdateRequiredResponse(status, error.response?.data)) return false;
  return status !== undefined && status >= 400 && status < 500;
};

const BASE64URL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** Decode a base64url string to a UTF-8 string without relying on atob/Buffer. */
const decodeBase64Url = (input: string): string => {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const char of trimTrailing(input, '=')) {
    const index = BASE64URL.indexOf(char);
    if (index < 0) throw new Error('Invalid base64url');
    value = (value << 6) | index;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out += String.fromCodePoint((value >> bits) & 0xff);
    }
  }
  return out;
};

/** `exp` (seconds since epoch) of a JWT, or null when it cannot be read. */
export const decodeJwtExp = (token: string): number | null => {
  try {
    const payload = token.split('.')[1];
    if (!payload) return null;
    const parsed = JSON.parse(decodeBase64Url(payload)) as { exp?: unknown };
    return typeof parsed.exp === 'number' ? parsed.exp : null;
  } catch {
    return null;
  }
};

/** True when the token is expired or expires within the skew. Unreadable tokens count as expiring. */
export const isExpiringSoon = (token: string, now: number = Date.now()): boolean => {
  const exp = decodeJwtExp(token);
  return exp === null || exp * 1000 - now <= EXPIRY_SKEW_MS;
};

let refreshInFlight: Promise<string> | null = null;

interface LockManagerLike {
  request<T>(name: string, callback: () => Promise<T>): Promise<T>;
}

/**
 * Web only: browser tabs share one localStorage but not this module's single-flight state, so
 * two tabs could present the same refresh token (the second one would then look like theft).
 * The Web Locks API serialises the refresh across tabs. Elsewhere the in-process single-flight
 * is enough.
 */
const withCrossTabLock = <T>(callback: () => Promise<T>): Promise<T> => {
  const locks =
    Platform.OS === 'web' && typeof navigator !== 'undefined'
      ? (navigator as unknown as { locks?: LockManagerLike }).locks
      : undefined;
  return locks ? locks.request(REFRESH_LOCK_NAME, callback) : callback();
};

const requestNewTokens = async (): Promise<string> => {
  // The refresh token this refresh was started with (before waiting for the cross-tab lock)
  const startedWith = await getRefreshToken();
  if (!startedWith) throw new NoRefreshTokenError();

  return withCrossTabLock(async () => {
    // Re-read after acquiring the lock: another tab may have rotated the pair while we waited.
    const refreshToken = await getRefreshToken();
    if (!refreshToken) throw new NoRefreshTokenError();
    if (refreshToken !== startedWith) {
      const stored = await getAccessToken();
      if (stored && !isExpiringSoon(stored)) return stored; // use the other tab's result
    }

    // Plain axios: this call must not run through the API client interceptors.
    let response;
    try {
      response = await axios.post<{ token: string; refreshToken: string }>(
        `${API_BASE_URL}/auth/refresh`,
        { refreshToken },
        { timeout: 15000, headers: { 'Content-Type': 'application/json', ...appInfoHeaders() } },
      );
    } catch (error) {
      if (axios.isAxiosError(error) && isUpdateRequiredResponse(error.response?.status, error.response?.data)) {
        markUpdateRequired();
      }
      throw error;
    }
    await saveTokens({ token: response.data.token, refreshToken: response.data.refreshToken });
    return response.data.token;
  });
};

/**
 * Exchange the stored refresh token for a new pair and store it. Single-flight: every caller
 * that arrives while a refresh is running awaits the same promise. Resolves with the new
 * access token; rejects with NoRefreshTokenError / an axios error (see isRefreshRejected).
 */
export const refreshAccessToken = (): Promise<string> => {
  refreshInFlight ??= requestNewTokens().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
};

/**
 * The stored access token, refreshed first when it expires within 60 s.
 * Resolves null when there is no session (nothing stored, or the refresh was refused).
 * Rejects only on a transient failure (offline / 5xx) so callers can retry later.
 */
export const getFreshAccessToken = async (): Promise<string | null> => {
  const token = await getAccessToken();
  if (!token) return null;
  if (!isExpiringSoon(token)) return token;
  try {
    return await refreshAccessToken();
  } catch (error) {
    if (isRefreshRejected(error)) return null;
    throw error;
  }
};
