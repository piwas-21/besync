/**
 * BeSync API Client
 * Axios instance with auth interceptors
 *
 * Sessions: a 15 minute access token plus a rotating refresh token. On a 401 the client
 * exchanges the refresh token ONCE (single-flight: concurrent 401s share one refresh) and
 * retries the failed request with the new access token. The session ends (tokens cleared,
 * chat socket closed) only when the refresh itself is refused. A network error or a 5xx
 * during the refresh keeps the tokens (a blip must not log the user out), and a second 401
 * after a successful refresh is just that request's error (e.g. a re-auth endpoint).
 */

import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { disconnectChatSocket } from '../services/chatSocket';
import { markTokenPendingUnregister } from '../services/pushTokenStore';
import { API_BASE_URL } from '../constants';
import { clearTokens, getAccessToken } from '../utils/authTokens';
import { isRefreshRejected, refreshAccessToken } from './tokenRefresh';
import { endSession, registerSessionEnder } from './sessionEvents';
import { appInfoHeaders, isUpdateRequiredResponse, markUpdateRequired } from './appVersion';

export { refreshAccessToken };

// Create axios instance
export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

/**
 * Endpoints whose 401 does NOT mean "access token expired": bad credentials, a bad
 * refresh token, a bad social ID token (link), or public endpoints. Never refresh-retried.
 */
const NO_REFRESH_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/social',
  '/auth/social/link',
  '/auth/refresh',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/verify-email',
  '/auth/resend-verification',
];

type RetriableConfig = InternalAxiosRequestConfig & { _retry?: boolean };

const requestPath = (url?: string): string => (url ?? '').split('?')[0] ?? '';

/**
 * The session is over: nothing can be sent any more. Registered as THE session ender, so the
 * chat socket ends the session through the same path (see sessionEvents.ts); AuthContext is
 * notified afterwards and signs the user out.
 */
const clearSession = async (): Promise<void> => {
  disconnectChatSocket();
  // No request can succeed any more, so the push token cannot be deleted now:
  // keep it as "pending unregister" for the next login / app start to retry.
  await markTokenPendingUnregister();
  await clearTokens();
};
registerSessionEnder(clearSession);

// Request interceptor - add auth token
apiClient.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    if (config.headers) {
      for (const [name, value] of Object.entries(appInfoHeaders())) config.headers.set(name, value);
    }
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

    // The server refuses this app version: block the UI (no session teardown).
    if (error.response && isUpdateRequiredResponse(error.response.status, error.response.data)) {
      markUpdateRequired();
      return Promise.reject(error);
    }

    if (
      error.response?.status !== 401 ||
      !original ||
      original._retry ||
      NO_REFRESH_PATHS.includes(requestPath(original.url))
    ) {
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
