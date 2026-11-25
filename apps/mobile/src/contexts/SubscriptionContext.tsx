/**
 * BeSync Subscription Context
 * Holds the server's SubscriptionStatus. The UI trusts the server, never CustomerInfo.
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
import { subscriptionApi, getSubscriptionErrorMessage, SubscriptionStatus } from '../api/subscription';

interface SubscriptionContextType {
  status: SubscriptionStatus | null;
  isLoading: boolean;
  /** True when the status could not be loaded (backend missing / offline). */
  loadFailed: boolean;
  isPremium: boolean;
  refresh: () => Promise<void>;
  /** Ask the server to re-check with RevenueCat (after purchase / restore). */
  syncAfterPurchase: () => Promise<void>;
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
  const currentUser = useRef<string | undefined>(undefined);
  currentUser.current = userId;

  const run = useCallback(async (call: () => Promise<SubscriptionStatus>, rethrow: boolean) => {
    const forUser = currentUser.current;
    if (!forUser) return;
    try {
      const next = await call();
      if (currentUser.current !== forUser) return;
      setStatus(next);
      setLoadFailed(false);
    } catch (err) {
      if (currentUser.current !== forUser) return;
      if (rethrow) {
        throw new Error(getSubscriptionErrorMessage(err, 'Something went wrong. Please try again.'));
      }
      setLoadFailed(true);
    }
  }, []);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    try {
      await run(subscriptionApi.getMe, false);
    } finally {
      setIsLoading(false);
    }
  }, [run]);

  const syncAfterPurchase = useCallback(() => run(subscriptionApi.sync, true), [run]);
  const pause = useCallback(() => run(subscriptionApi.pause, true), [run]);
  const resume = useCallback(() => run(subscriptionApi.resume, true), [run]);

  // Load on login / session restore; clear on logout.
  useEffect(() => {
    if (userId) {
      refresh();
    } else {
      setStatus(null);
      setLoadFailed(false);
    }
  }, [userId, refresh]);

  // Refresh when the app returns to the foreground.
  useEffect(() => {
    if (!userId) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') run(subscriptionApi.getMe, false);
    });
    return () => sub.remove();
  }, [userId, run]);

  const value = useMemo<SubscriptionContextType>(
    () => ({
      status,
      isLoading,
      loadFailed,
      isPremium: status?.isPremium ?? false,
      refresh,
      syncAfterPurchase,
      pause,
      resume,
    }),
    [status, isLoading, loadFailed, refresh, syncAfterPurchase, pause, resume]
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
