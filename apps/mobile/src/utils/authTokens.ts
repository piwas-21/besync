/**
 * Auth token storage helpers.
 *
 * The short-lived access token and the rotating refresh token live together in ONE secure-store
 * item (a JSON blob), so a write replaces both or neither: a crash or kill between two separate
 * writes can no longer leave a new access token with an already-revoked refresh token (or the
 * other way round). Reads fall back to the two legacy items written by earlier builds.
 */

import { storage } from './storage';
import { AUTH_TOKEN_KEY, REFRESH_TOKEN_KEY } from '../constants';

/** Single item holding `{ token, refreshToken }`. */
export const AUTH_SESSION_KEY = 'besync_auth_session';

export interface TokenPair {
  token: string;
  /** Absent only if the server did not send one; the stored refresh token is then kept. */
  refreshToken?: string;
}

interface StoredSession {
  token: string | null;
  refreshToken: string | null;
}

const parseSession = (raw: string): StoredSession | null => {
  try {
    const parsed = JSON.parse(raw) as { token?: unknown; refreshToken?: unknown };
    const token = typeof parsed.token === 'string' ? parsed.token : null;
    const refreshToken = typeof parsed.refreshToken === 'string' ? parsed.refreshToken : null;
    return token || refreshToken ? { token, refreshToken } : null;
  } catch {
    return null;
  }
};

/**
 * The stored session: the blob, or (migration read) the two legacy items. The read path never
 * writes, so it cannot overwrite a blob a concurrent saveTokens just stored; legacy items are
 * removed by the next saveTokens / clearTokens.
 */
const readSession = async (): Promise<StoredSession | null> => {
  const raw = await storage.getItem(AUTH_SESSION_KEY);
  if (raw) {
    const session = parseSession(raw);
    if (session) return session;
  }
  const [token, refreshToken] = await Promise.all([
    storage.getItem(AUTH_TOKEN_KEY),
    storage.getItem(REFRESH_TOKEN_KEY),
  ]);
  return token || refreshToken ? { token, refreshToken } : null;
};

const deleteLegacyItems = async (): Promise<void> => {
  await storage.deleteItem(AUTH_TOKEN_KEY);
  await storage.deleteItem(REFRESH_TOKEN_KEY);
};

export const getAccessToken = async (): Promise<string | null> => (await readSession())?.token ?? null;

export const getRefreshToken = async (): Promise<string | null> =>
  (await readSession())?.refreshToken ?? null;

export const saveTokens = async ({ token, refreshToken }: TokenPair): Promise<void> => {
  const kept = refreshToken ? refreshToken : ((await readSession())?.refreshToken ?? null);
  const session: StoredSession = { token, refreshToken: kept };
  await storage.setItem(AUTH_SESSION_KEY, JSON.stringify(session));
  await deleteLegacyItems();
};

export const clearTokens = async (): Promise<void> => {
  await storage.deleteItem(AUTH_SESSION_KEY);
  await deleteLegacyItems();
};
