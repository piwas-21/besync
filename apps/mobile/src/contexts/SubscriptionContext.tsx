/**
 * BeSync Subscription Context
 * Holds the server's SubscriptionStatus. The UI trusts the server, never CustomerInfo.
 *
 * A "pending activation" (store charged, server not yet confirmed) is remembered
 * in memory for the life of the provider. AsyncStorage is not a dependency of
 * this app, so it does not survive an app restart; RevenueCat's own restore
 * covers that case.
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
import { subscriptionApi, getSubscriptionErrorMessage, SubscriptionStatus } from '../api/subscription';

const SYNC_ATTEMPTS = 3;
const BACKOFF_BASE_MS = 1000;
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

    const attemptAll = async (): Promise<boolean> => {
      for (let attempt = 0; attempt < SYNC_ATTEMPTS; attempt += 1) {
        try {
          const next = await run(subscriptionApi.sync, true);
          if (next?.isPremium) {
            setPending(false);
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
        setPending(false);
        return true;
      }
      return false;
    };

    const current: Promise<boolean> = attemptAll().finally(() => {
      if (retryingRef.current === current) retryingRef.current = null;
    });
    retryingRef.current = current;
    return current;
  }, [run, setPending]);

  const activateAfterPurchase = useCallback(async () => {
    setPending(true);
    return retryActivation();
  }, [retryActivation, setPending]);

  // Load on login / session restore; clear on logout.
  useEffect(() => {
    if (userId) {
      refresh();
    } else {
      setStatus(null);
      setLoadFailed(false);
      setPending(false);
    }
  }, [userId, refresh, setPending]);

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
