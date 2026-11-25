/**
 * BeSync Purchases Service (RevenueCat)
 *
 * Thin wrapper around react-native-purchases. Everything is a safe no-op when
 * no API key is configured (EXPO_PUBLIC_REVENUECAT_IOS_KEY / _ANDROID_KEY), so
 * the app still runs. The server stays the source of truth for premium status;
 * this module only talks to the store.
 */

import { Platform } from 'react-native';
import Purchases, { PurchasesPackage } from 'react-native-purchases';

export const PURCHASES_UNAVAILABLE_MESSAGE = 'Purchases are not available in this build';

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
let lastUserId: string | null = null;

/** Configure RevenueCat once. Returns false when purchases are disabled. */
export const configurePurchases = (): boolean => {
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

export const isPurchasesAvailable = (): boolean => configured || !!apiKey();

/** Tie RevenueCat's app user id to our user id. Never throws. */
export const loginPurchases = async (userId: string): Promise<void> => {
  if (!configurePurchases() || lastUserId === userId) return;
  try {
    await Purchases.logIn(userId);
    lastUserId = userId;
  } catch {
    // Purchases are best-effort; the server decides premium status.
  }
};

export const logoutPurchases = async (): Promise<void> => {
  if (!configured) return;
  lastUserId = null;
  try {
    await Purchases.logOut();
  } catch {
    // Already anonymous, or offline. Nothing to do.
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

const requireConfigured = (): void => {
  if (!configurePurchases()) throw new PurchaseError(PURCHASES_UNAVAILABLE_MESSAGE);
};

/** Packages of the current offering (store-localised prices). */
export const getOfferingPackages = async (): Promise<PurchasesPackage[]> => {
  requireConfigured();
  try {
    const offerings = await Purchases.getOfferings();
    return offerings.current?.availablePackages ?? [];
  } catch (error) {
    throw mapError(error);
  }
};

/** Buy a package. A user cancellation is silent and returns 'cancelled'. */
export const purchasePackage = async (pkg: PurchasesPackage): Promise<PurchaseOutcome> => {
  requireConfigured();
  try {
    await Purchases.purchasePackage(pkg);
    return 'purchased';
  } catch (error) {
    if (isCancelled(error)) return 'cancelled';
    throw mapError(error);
  }
};

export const restorePurchases = async (): Promise<void> => {
  requireConfigured();
  try {
    await Purchases.restorePurchases();
  } catch (error) {
    throw mapError(error);
  }
};

export type { PurchasesPackage };
