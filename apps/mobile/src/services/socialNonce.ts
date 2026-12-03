/**
 * The server nonce cache of social sign-in (see `socialAuth.ts`): fetched ahead of the click per
 * purpose (login, link, delete), bound to the signed-in user for link and delete, single use, and
 * dropped after NONCE_MAX_AGE_MS. All of its state lives here.
 */
import { authApi, type SocialNoncePurpose } from '../api/auth';

/** A cached nonce is dropped (and refetched) after this long; the server keeps it for 5 minutes, so a taken nonce has 2 minutes left. */
export const NONCE_MAX_AGE_MS = 3 * 60 * 1000;

interface CachedNonce {
  nonce: string;
  fetchedAt: number;
}

/**
 * Link and delete nonces are bound to the signed-in user on the server, so they are cached per
 * (purpose, user); login nonces are anonymous. AuthContext tells us who is signed in.
 */
let nonceOwner: string | null = null;
/** How often a mounted sign-in surface refreshes its nonce (well inside the max age). */
export const NONCE_REFRESH_MS = 60 * 1000;

const nonceKey = (purpose: SocialNoncePurpose): string =>
  purpose === 'login' ? 'login' : `${purpose}:${nonceOwner ?? ''}`;

const nonceCache = new Map<string, CachedNonce>();
const nonceInFlight = new Map<string, Promise<void>>();
/** Live sign-in surfaces per purpose; an owner change refills only purposes with a count above zero. */
const registeredPurposes = new Map<SocialNoncePurpose, number>();

/**
 * Registers a mounted sign-in surface for `purpose` (ref-counted) and returns its unregister
 * function (call it on unmount; calling it twice is harmless).
 */
export const registerSocialNonceSurface = (purpose: SocialNoncePurpose): (() => void) => {
  registeredPurposes.set(purpose, (registeredPurposes.get(purpose) ?? 0) + 1);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const left = (registeredPurposes.get(purpose) ?? 0) - 1;
    if (left > 0) registeredPurposes.set(purpose, left);
    else registeredPurposes.delete(purpose);
  };
};

/** Sets the signed-in user id (null when signed out); drops every user-bound nonce on a change. */
export const setSocialNonceOwner = (userId: string | null): void => {
  if (userId === nonceOwner) return;
  nonceOwner = userId;
  for (const key of [...nonceCache.keys()]) if (key !== 'login') nonceCache.delete(key);
  for (const key of [...nonceInFlight.keys()]) if (key !== 'login') nonceInFlight.delete(key);
  // A mounted surface must not wait for its next tick to have a nonce for the new user.
  if (userId === null) return;
  for (const purpose of [...registeredPurposes.keys()]) if (purpose !== 'login') void prefetchSocialNonce(purpose);
};

/**
 * Fetches a server nonce ahead of the click (call it when a sign-in surface mounts, and again
 * periodically): the click handler must reach the provider without awaiting the network, or web
 * browsers block the popup. A fresh cached nonce or a request in flight makes this a no-op; a
 * failed request is swallowed (sign-in then goes on without a server nonce). A response that
 * arrives after the signed-in user changed is discarded.
 */
export const prefetchSocialNonce = (purpose: SocialNoncePurpose): Promise<void> => {
  const key = nonceKey(purpose);
  const cached = nonceCache.get(key);
  if (cached && Date.now() - cached.fetchedAt < NONCE_MAX_AGE_MS) return Promise.resolve();
  const pending = nonceInFlight.get(key);
  if (pending) return pending;
  const request: Promise<void> = authApi
    .getSocialNonce(purpose)
    .then(({ nonce }) => {
      if (typeof nonce === 'string' && nonce.length > 0 && nonceKey(purpose) === key) {
        nonceCache.set(key, { nonce, fetchedAt: Date.now() });
      }
    })
    .catch(() => undefined)
    .finally(() => {
      if (nonceInFlight.get(key) === request) nonceInFlight.delete(key);
    });
  nonceInFlight.set(key, request);
  return request;
};

/** Synchronously takes the ready nonce (single use) and starts fetching the next one. */
export const takeNonce = (purpose: SocialNoncePurpose): string | undefined => {
  const key = nonceKey(purpose);
  const cached = nonceCache.get(key);
  nonceCache.delete(key);
  void prefetchSocialNonce(purpose);
  if (!cached || Date.now() - cached.fetchedAt >= NONCE_MAX_AGE_MS) return undefined;
  return cached.nonce;
};

/** Test helper: forget cached nonces and the signed-in user. */
export const resetSocialNonceCache = (): void => {
  nonceCache.clear();
  nonceInFlight.clear();
  registeredPurposes.clear();
  nonceOwner = null;
};
