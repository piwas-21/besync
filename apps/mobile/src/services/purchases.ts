/**
 * BeSync Purchases Service (RevenueCat)
 *
 * Thin wrapper around react-native-purchases. Everything is a safe no-op when
 * no API key is configured (EXPO_PUBLIC_REVENUECAT_IOS_KEY / _ANDROID_KEY), so
 * the app still runs. The server stays the source of truth for premium status;
 * this module only talks to the store.
 *
 * Identity calls (configure, logIn, logOut) run strictly one after another
 * through a single promise chain, and a purchase/restore is only started when
 * RevenueCat's app user id equals our user id (never buy anonymously).
 */

import { Platform } from 'react-native';
import Purchases, { PurchasesPackage } from 'react-native-purchases';

export const PURCHASES_UNAVAILABLE_MESSAGE = 'Purchases are not available in this build';
export const IDENTITY_FAILED_MESSAGE = "Can't start purchase, check your connection";

export type PurchaseOutcome = 'purchased' | 'cancelled';

export class PurchaseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PurchaseError';
  }
}

const apiKey = (): string | undefined => {
  const key =
    Platform.OS === 'ios'
      ? process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY
      : Platform.OS === 'android'
        ? process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY
        : undefined;
  return key && key.trim().length > 0 ? key.trim() : undefined;
};

let configured = false;
/** The user id we want RevenueCat to use (null when logged out). */
let desiredUserId: string | null = null;

// Single chain: every identity operation waits for the previous one.
let identityChain: Promise<unknown> = Promise.resolve();
const serialize = <T>(task: () => Promise<T>): Promise<T> => {
  const next = identityChain.then(task, task);
  identityChain = next.catch(() => undefined);
  return next;
};

const configureNow = (): boolean => {
  if (configured) return true;
  const key = apiKey();
  if (!key) return false;
  try {
    Purchases.configure({ apiKey: key });
    configured = true;
  } catch {
    configured = false;
  }
  return configured;
};

/** Configure RevenueCat once. Returns false when purchases are disabled. */
export const configurePurchases = (): boolean => configureNow();

export const isPurchasesAvailable = (): boolean => configured || !!apiKey();

/** Make RevenueCat's app user id equal desiredUserId. Throws if it cannot. */
const syncIdentity = async (): Promise<void> => {
  if (!configureNow()) return;
  if (desiredUserId) {
    const current = await Purchases.getAppUserID();
    if (current !== desiredUserId) await Purchases.logIn(desiredUserId);
  } else if (await Purchases.isAnonymous()) {
    return;
  } else {
    await Purchases.logOut();
  }
};

/** Tie RevenueCat's app user id to our user id. Never throws. */
export const loginPurchases = (userId: string): Promise<void> => {
  desiredUserId = userId;
  return serialize(syncIdentity).catch(() => {
    // Retried on foreground and before any purchase.
  });
};

export const logoutPurchases = (): Promise<void> => {
  desiredUserId = null;
  return serialize(syncIdentity).catch(() => undefined);
};

/** Call on app foreground: retries an identity sync that failed earlier. */
export const retryPurchasesIdentity = (): Promise<void> =>
  desiredUserId ? loginPurchases(desiredUserId) : Promise.resolve();

/** Block purchase/restore unless RevenueCat is logged in as our user. */
const ensureIdentity = async (): Promise<void> => {
  if (!configureNow()) throw new PurchaseError(PURCHASES_UNAVAILABLE_MESSAGE);
  if (!desiredUserId) throw new PurchaseError(IDENTITY_FAILED_MESSAGE);
  try {
    await serialize(syncIdentity);
    if ((await Purchases.getAppUserID()) !== desiredUserId) throw new Error('identity mismatch');
  } catch {
    throw new PurchaseError(IDENTITY_FAILED_MESSAGE);
  }
};

const mapError = (error: unknown): PurchaseError => {
  const e = error as { code?: string | number } | undefined;
  switch (String(e?.code ?? '')) {
    case '2': // STORE_PROBLEM
      return new PurchaseError('The store had a problem. Please try again in a moment.');
    case '3': // PURCHASE_NOT_ALLOWED
      return new PurchaseError('Purchases are not allowed on this device.');
    case '4': // PURCHASE_INVALID
      return new PurchaseError('The purchase could not be completed. You have not been charged.');
    case '5': // PRODUCT_NOT_AVAILABLE_FOR_PURCHASE
      return new PurchaseError('This pass is currently unavailable. Please try again later.');
    case '6': // PRODUCT_ALREADY_PURCHASED
      return new PurchaseError('You already own this. Try Restore purchases.');
    case '7': // RECEIPT_ALREADY_IN_USE
    case '13':
    case '40': // RECEIPT_IN_USE_BY_OTHER_SUBSCRIBER
      return new PurchaseError('This purchase belongs to another account.');
    case '15': // OPERATION_ALREADY_IN_PROGRESS
      return new PurchaseError('A purchase is already in progress.');
    case '10': // NETWORK_ERROR
    case '35': // OFFLINE_CONNECTION_ERROR
      return new PurchaseError('No connection. Check your internet and try again.');
    case '20': // PAYMENT_PENDING
      return new PurchaseError('Your payment is pending. Premium will activate once it completes.');
    default:
      return new PurchaseError('Something went wrong. Please try again.');
  }
};

const isCancelled = (error: unknown): boolean => {
  const e = error as { userCancelled?: boolean; code?: string | number } | undefined;
  return e?.userCancelled === true || String(e?.code ?? '') === '1';
};

/** Packages of the current offering (store-localised prices). */
export const getOfferingPackages = async (): Promise<PurchasesPackage[]> => {
  if (!configureNow()) throw new PurchaseError(PURCHASES_UNAVAILABLE_MESSAGE);
  try {
    const offerings = await Purchases.getOfferings();
    return offerings.current?.availablePackages ?? [];
  } catch (error) {
    throw mapError(error);
  }
};

/** Buy a package. A user cancellation is silent and returns 'cancelled'. */
export const purchasePackage = async (pkg: PurchasesPackage): Promise<PurchaseOutcome> => {
  await ensureIdentity();
  try {
    await Purchases.purchasePackage(pkg);
    return 'purchased';
  } catch (error) {
    if (isCancelled(error)) return 'cancelled';
    throw mapError(error);
  }
};

export const restorePurchases = async (): Promise<void> => {
  await ensureIdentity();
  try {
    await Purchases.restorePurchases();
  } catch (error) {
    throw mapError(error);
  }
};

export type { PurchasesPackage };
