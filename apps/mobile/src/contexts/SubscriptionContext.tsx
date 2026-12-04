/**
 * BeSync Subscription Context
 * Holds the server's SubscriptionStatus. The UI trusts the server, never CustomerInfo.
 *
 * A "pending activation" (store charged, server not yet confirmed) is remembered in
 * memory and also in SecureStore (key per user id), so it survives an app restart.
 * The stored marker never makes the user Premium: on mount / user change it only sets
 * activationPending and triggers the same server re-check (retryActivation) as a
 * foreground. It is cleared when the server reports an active pass (or a paused one that grew since the purchase), when the
 * give-up rule below holds, or after 48 hours (hard cap).
 * Give-up rule (a wrong give-up would show Buy again after a charge): a round counts
 * only when `sync` answered with isPremium === false (a definite answer; errors,
 * timeouts and offline never count), at most one round per user per app launch counts,
 * and the marker is dropped only with >= 2 counted rounds AND a marker >= 24h old.
 * Logout keeps the marker under the old user's key (a new user reads their own key).
 * Storage failures are best effort.
 */

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AppState } from 'react-native';
import { useAuth } from './AuthContext';
import { retryPurchasesIdentity } from '../services/purchases';
import { subscriptionApi, getSubscriptionErrorMessage, SubscriptionStatus } from '../api/subscription';
import {
  clearPendingActivationMarker,
  nextRound,
  passGrew,
  readPendingMarker,
  writeMarker,
} from './subscriptionMarker';
import { runActivationRound } from './subscriptionActivation';
import type { SubscriptionContextType } from './subscriptionContextType';

const SubscriptionContext = createContext<SubscriptionContextType | undefined>(undefined);

export const SubscriptionProvider: React.FC<Readonly<{ children: ReactNode }>> = ({ children }) => {
  const { user } = useAuth();
  const userId = user?.id;
  const [status, setStatus] = useState<SubscriptionStatus | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [activationPending, setActivationPending] = useState(false);
  const pendingRef = useRef(false);
  const statusRef = useRef<SubscriptionStatus | null>(null);
  // Status known before the purchase being activated (in memory only; none after a restart).
  const baselineRef = useRef<SubscriptionStatus | null>(null);
  /** The server confirms a pass: active, or paused and longer than before the purchase. */
  const confirmsPass = useCallback(
    (next: SubscriptionStatus | undefined): boolean =>
      !!next && (next.isPremium || (next.isFrozen && passGrew(baselineRef.current, next))),
    []
  );
  // Users whose retry round already counted in this app launch (the provider lives for the launch).
  const countedThisLaunch = useRef<Set<string>>(new Set());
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
      await (value
        ? writeMarker(forUser, { savedAt: Date.now(), rounds: 0 })
        : clearPendingActivationMarker(forUser));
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
        statusRef.current = next;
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

  const syncAfterPurchase = useCallback(async () => {
    const forUser = currentUser.current;
    const next = await run(subscriptionApi.sync, true);
    // A manual restore that the server confirms settles a pending activation too.
    if (confirmsPass(next) && pendingRef.current) await markPending(false, forUser);
    return next;
  }, [run, markPending, confirmsPass]);
  const pause = useCallback(async () => {
    await run(subscriptionApi.pause, true);
  }, [run]);
  const resume = useCallback(async () => {
    await run(subscriptionApi.resume, true);
  }, [run]);

  /**
   * A round got a definite "not entitled" from sync. Counts at most once per user per app
   * launch; gives the marker up only with >= GIVE_UP_ROUNDS counted rounds and an old marker.
   */
  const recordDefiniteRound = useCallback(
    async (forUser: string | undefined) => {
      if (!forUser || currentUser.current !== forUser || !pendingRef.current) return;
      if (countedThisLaunch.current.has(forUser)) return;
      countedThisLaunch.current.add(forUser);
      const marker = await readPendingMarker(forUser);
      if (currentUser.current !== forUser) return;
      const { savedAt, rounds, giveUp } = nextRound(marker, Date.now());
      if (giveUp) {
        await markPending(false, forUser);
      } else {
        await writeMarker(forUser, { savedAt, rounds });
      }
    },
    [markPending]
  );

  const retryActivation = useCallback((): Promise<boolean> => {
    // A retry is already running: join it and return its real outcome.
    if (retryingRef.current) return retryingRef.current;

    const forUser = currentUser.current;
    const attemptAll = async (): Promise<boolean> => {
      const outcome = await runActivationRound({
        sync: () => run(subscriptionApi.sync, true),
        read: () => run(subscriptionApi.getMe, false),
        confirms: confirmsPass,
      });
      if (outcome === 'confirmed') {
        await markPending(false, forUser);
        return true;
      }
      if (outcome === 'definiteNo') await recordDefiniteRound(forUser);
      return false;
    };

    const current: Promise<boolean> = attemptAll().finally(() => {
      if (retryingRef.current === current) retryingRef.current = null;
    });
    retryingRef.current = current;
    return current;
  }, [run, markPending, recordDefiniteRound, confirmsPass]);

  const activateAfterPurchase = useCallback(async () => {
    baselineRef.current = statusRef.current;
    await markPending(true, currentUser.current);
    return retryActivation();
  }, [retryActivation, markPending]);

  // Load on login / session restore; clear on logout.
  useEffect(() => {
    if (userId) {
      // New user: never join or inherit the previous user's pending state or retry.
      retryingRef.current = null;
      baselineRef.current = null;
      setPending(false);
      void refresh();
      // A marker left by a killed app: flag it pending and re-check with the server once.
      void readPendingMarker(userId).then((found) => {
        if (!found || currentUser.current !== userId) return;
        setPending(true);
        void retryActivation();
      });
    } else {
      retryingRef.current = null;
      baselineRef.current = null;
      statusRef.current = null;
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
      void retryPurchasesIdentity();
      if (pendingRef.current) void retryActivation();
      else void run(subscriptionApi.getMe, false);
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
      status, isLoading, loadFailed, activationPending, refresh, syncAfterPurchase,
      activateAfterPurchase, retryActivation, pause, resume,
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
