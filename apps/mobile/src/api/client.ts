/**
 * BeSync API Client
 * Axios instance with auth interceptors
 *
 * Sessions: a 15 minute access token plus a rotating refresh token. On a 401 the client
 * exchanges the refresh token ONCE (single-flight: concurrent 401s share one refresh) and
 * retries the failed request with the new access token. If the refresh is refused the
 * session is over: tokens are cleared and the chat socket is closed. A network error or a
 * 5xx during the refresh keeps the tokens (a blip must not log the user out).
 */

import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { disconnectChatSocket } from '../services/chatSocket';
import { markTokenPendingUnregister } from '../services/pushTokenStore';
import { API_BASE_URL } from '../constants';
import { clearTokens, getAccessToken, getRefreshToken, saveTokens } from '../utils/authTokens';

// Create axios instance
export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

/** Endpoints whose 401 means "bad credentials / bad refresh token", never "token expired". */
const NO_REFRESH_PATHS = ['/auth/login', '/auth/register', '/auth/social', '/auth/refresh'];

type RetriableConfig = InternalAxiosRequestConfig & { _retry?: boolean };

class NoRefreshTokenError extends Error {
  constructor() {
    super('No refresh token stored');
    this.name = 'NoRefreshTokenError';
  }
}

const requestPath = (url?: string): string => (url ?? '').split('?')[0] ?? '';

/** The refresh was refused by the server (as opposed to a network error / 5xx). */
const isRefreshRejected = (error: unknown): boolean => {
  if (error instanceof NoRefreshTokenError) return true;
  if (!axios.isAxiosError(error)) return false;
  const status = error.response?.status;
  return status !== undefined && status >= 400 && status < 500;
};

let refreshInFlight: Promise<string> | null = null;

/**
 * Exchange the stored refresh token for a new pair and store it. Single-flight: every caller
 * that arrives while a refresh is running awaits the same promise. Resolves with the new
 * access token.
 */
export const refreshAccessToken = (): Promise<string> => {
  if (!refreshInFlight) {
    refreshInFlight = requestNewTokens().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
};

const requestNewTokens = async (): Promise<string> => {
  const refreshToken = await getRefreshToken();
  if (!refreshToken) throw new NoRefreshTokenError();

  // Plain axios: this call must not run through the interceptors below.
  const response = await axios.post<{ token: string; refreshToken: string }>(
    `${API_BASE_URL}/auth/refresh`,
    { refreshToken },
    { timeout: 15000, headers: { 'Content-Type': 'application/json' } },
  );
  await saveTokens({ token: response.data.token, refreshToken: response.data.refreshToken });
  return response.data.token;
};

/** The session is over: nothing can be sent any more. */
const endSession = async (): Promise<void> => {
  disconnectChatSocket();
  // No request can succeed any more, so the push token cannot be deleted now:
  // keep it as "pending unregister" for the next login / app start to retry.
  await markTokenPendingUnregister();
  await clearTokens();
};

// Request interceptor - add auth token
apiClient.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    const token = await getAccessToken();
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error: AxiosError) => {
    return Promise.reject(error);
  }
);

// Response interceptor - handle 401 (access token expired / revoked)
apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as RetriableConfig | undefined;

    if (
      error.response?.status !== 401 ||
      !original ||
      NO_REFRESH_PATHS.includes(requestPath(original.url))
    ) {
      return Promise.reject(error);
    }

    // Already retried once with a fresh token and still 401: the session is revoked.
    if (original._retry) {
      await endSession();
      return Promise.reject(error);
    }
    original._retry = true;

    try {
      // If another request already refreshed while this one was in flight, just retry;
      // otherwise refresh (single-flight).
      const sent = original.headers?.Authorization;
      const current = await getAccessToken();
      if (!current || sent === `Bearer ${current}`) {
        await refreshAccessToken();
      }
    } catch (refreshError) {
      if (isRefreshRejected(refreshError)) {
        await endSession();
        return Promise.reject(error);
      }
      // Offline / server error during the refresh: keep the session, surface the failure.
      return Promise.reject(refreshError);
    }

    // The request interceptor attaches the new access token from storage.
    return apiClient(original);
  }
);

export default apiClient;
