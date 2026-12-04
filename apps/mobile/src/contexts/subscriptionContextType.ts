/** What useSubscription() returns (see SubscriptionContext). */

import type { SubscriptionStatus } from '../api/subscription';

export interface SubscriptionContextType {
  status: SubscriptionStatus | null;
  isLoading: boolean;
  /** True when the status could not be loaded (backend missing / offline). */
  loadFailed: boolean;
  isPremium: boolean;
  /** Store charged but the server has not confirmed the pass yet. */
  activationPending: boolean;
  refresh: () => Promise<void>;
  /** Ask the server to re-check with RevenueCat once; returns the new status. */
  syncAfterPurchase: () => Promise<SubscriptionStatus | undefined>;
  /** After a charge: remember it as pending, then sync with backoff. True when the pass is active. */
  activateAfterPurchase: () => Promise<boolean>;
  /** Retry a pending activation (sync with backoff, then refresh). True when the pass is active. */
  retryActivation: () => Promise<boolean>;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
}
