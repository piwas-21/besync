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
const PENDING_MAX_AGE_MS = 48 * 60 * 60 * 1000;
/** A marker dated further ahead than this (clock moved back) is treated as expired. */
const CLOCK_SKEW_MS = 5 * 60 * 1000;
/** Counted (definite not-entitled, one per launch) rounds needed before giving up the marker... */
const GIVE_UP_ROUNDS = 2;
/** ...and the marker must be at least this old. */
const GIVE_UP_MIN_AGE_MS = 24 * 60 * 60 * 1000;
// SecureStore keys allow only [A-Za-z0-9._-].
const pendingKey = (userId: string) => `besync.premium-pending.${userId.replace(/[^A-Za-z0-9._-]/g, '_')}`;

interface PendingMarker {
  savedAt: number;
  /** Complete retry rounds that ended not entitled. */
  rounds: number;
}

/**
 * True when a frozen pass is longer than the one known before the purchase (remainingDays or
 * expiresAt grew), i.e. the purchase landed on it. No baseline means no proof: false.
 */
const passGrew = (before: SubscriptionStatus | null, next: SubscriptionStatus): boolean => {
  if (!before) return false;
  if (next.remainingDays != null && before.remainingDays != null && next.remainingDays > before.remainingDays) return true;
  const a = before.expiresAt ? Date.parse(before.expiresAt) : NaN;
  const b = next.expiresAt ? Date.parse(next.expiresAt) : NaN;
  return Number.isFinite(a) && Number.isFinite(b) && b > a;
};

const warnStorage = (action: string) => {
  if (__DEV__) console.warn(`[subscription] could not ${action} the pending activation marker`);
};

async function writeMarker(userId: string, marker: PendingMarker): Promise<void> {
  try {
    await storage.setItem(pendingKey(userId), JSON.stringify(marker));
  } catch {
    warnStorage('save');
  }
}

/** Remove the marker for a user (server confirmed an active pass, or give-up). Never throws. */
async function clearPendingActivationMarker(userId: string): Promise<void> {
  try {
    await storage.deleteItem(pendingKey(userId));
  } catch {
    warnStorage('clear');
  }
}

function parseMarker(raw: string): PendingMarker | null {
  try {
    const parsed = JSON.parse(raw) as Partial<PendingMarker>;
    if (typeof parsed?.savedAt !== 'number' || !Number.isFinite(parsed.savedAt)) return null;
    const rounds = typeof parsed.rounds === 'number' && parsed.rounds >= 0 ? parsed.rounds : 0;
    return { savedAt: parsed.savedAt, rounds };
  } catch {
    return null;
  }
}

/** The fresh marker for this user, or null. Expired, future-dated or unreadable ones are dropped. */
async function readPendingMarker(userId: string): Promise<PendingMarker | null> {
  try {
    const raw = await storage.getItem(pendingKey(userId));
    if (raw === null) return null;
    const marker = parseMarker(raw);
    const age = marker ? Date.now() - marker.savedAt : Infinity;
    if (marker && age <= PENDING_MAX_AGE_MS && age >= -CLOCK_SKEW_MS) {
      return marker;
    }
    await clearPendingActivationMarker(userId);
    return null;
  } catch {
    warnStorage('read');
    return null;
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
      // A missing or unreadable marker starts again from zero (never jumps to the threshold).
      const savedAt = marker?.savedAt ?? Date.now();
      const rounds = (marker?.rounds ?? 0) + 1;
      if (rounds >= GIVE_UP_ROUNDS && Date.now() - savedAt >= GIVE_UP_MIN_AGE_MS) {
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
      let definiteNo = false;
      for (let attempt = 0; attempt < SYNC_ATTEMPTS; attempt += 1) {
        try {
          const next = await run(subscriptionApi.sync, true);
          // A paused pass only settles the marker when it grew since before the purchase.
          if (confirmsPass(next)) {
            await markPending(false, forUser);
            return true;
          }
          // Only a server answer without any pass is definite (a paused pass is not "no").
          if (next && !next.isFrozen) definiteNo = true;
        } catch {
          // fall through to backoff
        }
        if (attempt < SYNC_ATTEMPTS - 1) await wait(BACKOFF_BASE_MS * 2 ** attempt);
      }
      // Last resort: a plain read in case the sync endpoint itself is failing.
      const latest = await run(subscriptionApi.getMe, false);
      if (confirmsPass(latest)) {
        await markPending(false, forUser);
        return true;
      }
      if (definiteNo) await recordDefiniteRound(forUser);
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
