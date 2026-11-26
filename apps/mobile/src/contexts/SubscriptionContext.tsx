/**
 * BeSync Subscription Context
 * Holds the server's SubscriptionStatus. The UI trusts the server, never CustomerInfo.
 *
 * A "pending activation" (store charged, server not yet confirmed) is remembered in
 * memory and also in SecureStore (key per user id), so it survives an app restart.
 * The stored marker never makes the user Premium: on mount / user change it only sets
 * activationPending and triggers the same server re-check (retryActivation) as a
 * foreground. It is cleared when the server confirms an active pass. A definite "not
 * entitled" after the retries keeps it (webhook lag is possible); it expires after
 * PENDING_MAX_AGE_MS so it cannot retry forever. Logout keeps the marker under the old
 * user's key (a new user reads their own key). Storage failures are best effort.
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  ReactNode,
} from 'react';
import { AppState } from 'react-native';
import { useAuth } from './AuthContext';
import { retryPurchasesIdentity } from '../services/purchases';
import { storage } from '../utils/storage';
import { subscriptionApi, getSubscriptionErrorMessage, SubscriptionStatus } from '../api/subscription';

const SYNC_ATTEMPTS = 3;
const BACKOFF_BASE_MS = 1000;
/** A stored marker older than this is dropped instead of retried. */
const PENDING_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
// SecureStore keys allow only [A-Za-z0-9._-].
const pendingKey = (userId: string) => `besync.premium-pending.${userId.replace(/[^A-Za-z0-9._-]/g, '_')}`;

const warnStorage = (action: string) => {
  if (__DEV__) console.warn(`[subscription] could not ${action} the pending activation marker`);
};

async function savePendingMarker(userId: string): Promise<void> {
  try {
    await storage.setItem(pendingKey(userId), String(Date.now()));
  } catch {
    warnStorage('save');
  }
}

async function clearPendingMarker(userId: string): Promise<void> {
  try {
    await storage.deleteItem(pendingKey(userId));
  } catch {
    warnStorage('clear');
  }
}

/** True when a fresh marker exists for this user. Expired or unreadable ones count as none. */
async function hasPendingMarker(userId: string): Promise<boolean> {
  try {
    const raw = await storage.getItem(pendingKey(userId));
    if (raw === null) return false;
    const savedAt = Number(raw);
    if (Number.isFinite(savedAt) && Date.now() - savedAt <= PENDING_MAX_AGE_MS) return true;
    await clearPendingMarker(userId);
    return false;
  } catch {
    warnStorage('read');
    return false;
  }
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

interface SubscriptionContextType {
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

const SubscriptionContext = createContext<SubscriptionContextType | undefined>(undefined);

export const SubscriptionProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const userId = user?.id;
  const [status, setStatus] = useState<SubscriptionStatus | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [activationPending, setActivationPending] = useState(false);
  const pendingRef = useRef(false);
  // The in-flight retry, shared by every concurrent caller so they get the real outcome.
  const retryingRef = useRef<Promise<boolean> | null>(null);
  const currentUser = useRef<string | undefined>(undefined);
  currentUser.current = userId;

  const setPending = useCallback((value: boolean) => {
    pendingRef.current = value;
    setActivationPending(value);
  }, []);

  /** Pending state plus the stored marker for `forUser` (best effort, never throws). */
  const markPending = useCallback(
    async (value: boolean, forUser: string | undefined) => {
      setPending(value);
      if (!forUser) return;
      await (value ? savePendingMarker(forUser) : clearPendingMarker(forUser));
    },
    [setPending]
  );

  const run = useCallback(
    async (call: () => Promise<SubscriptionStatus>, rethrow: boolean): Promise<SubscriptionStatus | undefined> => {
      const forUser = currentUser.current;
      if (!forUser) return undefined;
      try {
        const next = await call();
        if (currentUser.current !== forUser) return undefined;
        setStatus(next);
        setLoadFailed(false);
        return next;
      } catch (err) {
        if (currentUser.current !== forUser) return undefined;
        if (rethrow) {
          throw new Error(getSubscriptionErrorMessage(err, 'Something went wrong. Please try again.'));
        }
        setLoadFailed(true);
        return undefined;
      }
    },
    []
  );

  const refresh = useCallback(async () => {
    setIsLoading(true);
    try {
      await run(subscriptionApi.getMe, false);
    } finally {
      setIsLoading(false);
    }
  }, [run]);

  const syncAfterPurchase = useCallback(() => run(subscriptionApi.sync, true), [run]);
  const pause = useCallback(async () => {
    await run(subscriptionApi.pause, true);
  }, [run]);
  const resume = useCallback(async () => {
    await run(subscriptionApi.resume, true);
  }, [run]);

  const retryActivation = useCallback((): Promise<boolean> => {
    // A retry is already running: join it and return its real outcome.
    if (retryingRef.current) return retryingRef.current;

    const forUser = currentUser.current;
    const attemptAll = async (): Promise<boolean> => {
      for (let attempt = 0; attempt < SYNC_ATTEMPTS; attempt += 1) {
        try {
          const next = await run(subscriptionApi.sync, true);
          if (next?.isPremium) {
            await markPending(false, forUser);
            return true;
          }
        } catch {
          // fall through to backoff
        }
        if (attempt < SYNC_ATTEMPTS - 1) await wait(BACKOFF_BASE_MS * 2 ** attempt);
      }
      // Last resort: a plain read in case the sync endpoint itself is failing.
      const latest = await run(subscriptionApi.getMe, false);
      if (latest?.isPremium) {
        await markPending(false, forUser);
        return true;
      }
      return false;
    };

    const current: Promise<boolean> = attemptAll().finally(() => {
      if (retryingRef.current === current) retryingRef.current = null;
    });
    retryingRef.current = current;
    return current;
  }, [run, markPending]);

  const activateAfterPurchase = useCallback(async () => {
    await markPending(true, currentUser.current);
    return retryActivation();
  }, [retryActivation, markPending]);

  // Load on login / session restore; clear on logout.
  useEffect(() => {
    if (userId) {
      refresh();
      // A marker left by a killed app: flag it pending and re-check with the server once.
      hasPendingMarker(userId).then((found) => {
        if (!found || currentUser.current !== userId) return;
        setPending(true);
        retryActivation();
      });
    } else {
      setStatus(null);
      setLoadFailed(false);
      setPending(false);
    }
  }, [userId, refresh, setPending, retryActivation]);

  // On foreground: retry a swallowed RevenueCat login, retry a pending activation, refresh status.
  useEffect(() => {
    if (!userId) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      retryPurchasesIdentity();
      if (pendingRef.current) retryActivation();
      else run(subscriptionApi.getMe, false);
    });
    return () => sub.remove();
  }, [userId, run, retryActivation]);

  const value = useMemo<SubscriptionContextType>(
    () => ({
      status,
      isLoading,
      loadFailed,
      isPremium: status?.isPremium ?? false,
      activationPending,
      refresh,
      syncAfterPurchase,
      activateAfterPurchase,
      retryActivation,
      pause,
      resume,
    }),
    [
      status,
      isLoading,
      loadFailed,
      activationPending,
      refresh,
      syncAfterPurchase,
      activateAfterPurchase,
      retryActivation,
      pause,
      resume,
    ]
  );

  return <SubscriptionContext.Provider value={value}>{children}</SubscriptionContext.Provider>;
};

export const useSubscription = (): SubscriptionContextType => {
  const context = useContext(SubscriptionContext);
  if (context === undefined) {
    throw new Error('useSubscription must be used within a SubscriptionProvider');
  }
  return context;
};

export default SubscriptionContext;
