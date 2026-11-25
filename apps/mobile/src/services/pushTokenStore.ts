/**
 * Push token bookkeeping (storage only, no network).
 *
 * Two keys:
 * - the token this device registered with core-api for the signed-in user
 * - a "pending unregister" token: a token the server may still hold for a user who
 *   signed out (or whose session was forced out by a 401) and that must be deleted
 *   with a valid session, or moved by the next registration.
 *
 * Kept free of API imports so api/client.ts (401 interceptor) can use it without a cycle.
 */

import { storage } from '../utils/storage';

const TOKEN_KEY = 'besync_push_token';
const PENDING_KEY = 'besync_push_pending_unregister';

const safely = async <T>(work: () => Promise<T>, fallback: T): Promise<T> => {
  try {
    return await work();
  } catch {
    return fallback;
  }
};

export const getRegisteredToken = (): Promise<string | null> =>
  safely(() => storage.getItem(TOKEN_KEY), null);

export const saveRegisteredToken = (token: string): Promise<void> =>
  safely(() => storage.setItem(TOKEN_KEY, token), undefined);

export const getPendingUnregisterToken = (): Promise<string | null> =>
  safely(() => storage.getItem(PENDING_KEY), null);

export const clearPendingUnregisterToken = (): Promise<void> =>
  safely(() => storage.deleteItem(PENDING_KEY), undefined);

/**
 * Move the registered token to "pending unregister". Synchronous in effect (storage
 * only), so it is safe to call from the 401 interceptor where no request can succeed.
 *
 * KNOWN LIMITATION: after a forced 401 logout with no later login on this device,
 * nothing can delete the token (no valid session), so core-api keeps sending that
 * user's pushes to this phone until the next login here moves/deletes the token.
 * Follow-up: a server-side TTL that expires tokens whose lastSeenAt has not been
 * refreshed in 30 days.
 */
export async function markTokenPendingUnregister(): Promise<string | null> {
  const token = await getRegisteredToken();
  if (!token) return null;
  await safely(() => storage.setItem(PENDING_KEY, token), undefined);
  await safely(() => storage.deleteItem(TOKEN_KEY), undefined);
  return token;
}
