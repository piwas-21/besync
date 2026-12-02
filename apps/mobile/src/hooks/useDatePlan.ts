/**
 * useDatePlan
 * Availability, the (single) date plan of a conversation and the actions on it.
 * Listens to `date_plan_updated` so the other person's answer shows up live.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { Socket } from 'socket.io-client';
import { getApiErrorCode } from '../api/apiError';
import {
  datePlanApi,
  type Availability,
  type CancelReasonKey,
  type DatePlan,
  type DatePlanResult,
  type ProposeDatePlan,
} from '../api/datePlan';
import { getChatSocket, WS_EVENTS } from '../services/chatSocket';

/** Why the last action failed; the screen turns the key into kind copy. */
export type DatePlanErrorKey =
  | 'availability_limit'
  | 'availability_date_limit'
  | 'date_not_in_overlap'
  | 'plan_not_open'
  | 'only_other_can_answer'
  | 'conversation_closed'
  | 'unknown';

interface DatePlanUpdatedPayload {
  conversationId: string;
  plan: DatePlan;
}

/** Maps a failed request to an error key (429 AVAILABILITY_CHANGE_LIMIT, 409 DATE_*, ...). */
export const mapDatePlanError = (err: unknown): DatePlanErrorKey => {
  const code = getApiErrorCode(err);
  const status = (err as { response?: { status?: number } } | null)?.response?.status;
  // 429 AVAILABILITY_DATE_LIMIT (T-074): the day's cap of 10 different evenings, not the 3 changes.
  if (code === 'AVAILABILITY_DATE_LIMIT' && status === 429) return 'availability_date_limit';
  if (code === 'AVAILABILITY_CHANGE_LIMIT' || status === 429) return 'availability_limit';
  switch (code) {
    case 'DATE_NOT_IN_OVERLAP':
      return 'date_not_in_overlap';
    case 'DATE_PLAN_NOT_OPEN':
      return 'plan_not_open';
    case 'ONLY_OTHER_CAN_ANSWER':
      return 'only_other_can_answer';
    case 'CONVERSATION_CLOSED':
      return 'conversation_closed';
    default:
      return 'unknown';
  }
};

/**
 * The socket plan replaces ours, but never carries a check-in (it is per user), so the
 * check-in we already know for the same plan is kept.
 */
const withOwnCheckIn = (incoming: DatePlan, current: DatePlan | null): DatePlan =>
  current && current.id === incoming.id && current.checkIn
    ? { ...incoming, checkIn: current.checkIn }
    : incoming;

export function useDatePlan(conversationId: string, myUserId: string | undefined) {
  const [availability, setAvailability] = useState<Availability | null>(null);
  const [plan, setPlan] = useState<DatePlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<DatePlanErrorKey | null>(null);
  const conversationRef = useRef(conversationId);
  conversationRef.current = conversationId;
  const planRef = useRef<DatePlan | null>(null);
  // The action that is running (a double tap must send one request); reset per conversation.
  const inFlightRef = useRef<object | null>(null);
  const navigation = useNavigation();
  planRef.current = plan;

  const isCurrent = useCallback(
    (id: string) => conversationRef.current === id,
    []
  );

  const refresh = useCallback(async (): Promise<void> => {
    const id = conversationId;
    try {
      const [nextAvailability, nextPlan] = await Promise.all([
        datePlanApi.getAvailability(id),
        datePlanApi.getPlan(id),
      ]);
      if (!isCurrent(id)) return;
      setAvailability(nextAvailability);
      setPlan((current) => (nextPlan ? withOwnCheckIn(nextPlan, current) : null));
    } catch (err) {
      if (isCurrent(id)) setError(mapDatePlanError(err));
    } finally {
      if (isCurrent(id)) setLoading(false);
    }
  }, [conversationId, isCurrent]);

  // A new conversation starts from scratch: nothing of the old one (or its pending action) leaks.
  useEffect(() => {
    inFlightRef.current = null;
    setBusy(false);
    setLoading(true);
    setAvailability(null);
    setPlan(null);
    setError(null);
    void refresh();
  }, [conversationId, refresh]);

  // Live updates. The event reaches every socket of the user, so other conversations are ignored.
  // Same mechanism as useChatThread.attach(): the shared socket is torn down when another thread
  // closes (disconnectChatSocket) and rebuilt on demand, so the listeners are bound to whatever
  // getChatSocket() returns now, again on app foreground and screen focus, and the plan is read
  // again afterwards (an update may have been missed meanwhile).
  useEffect(() => {
    let cancelled = false;
    let bound: Socket | null = null;
    const onUpdated = (payload: DatePlanUpdatedPayload) => {
      if (payload?.conversationId !== conversationId || !payload.plan) return;
      setPlan((current) => withOwnCheckIn(payload.plan, current));
    };
    const onConnect = () => {
      void refresh();
    };
    const unbind = () => {
      bound?.off(WS_EVENTS.DATE_PLAN_UPDATED, onUpdated);
      bound?.off('connect', onConnect);
      bound = null;
    };
    const attach = async (resume: boolean) => {
      try {
        const sock = await getChatSocket();
        if (cancelled) return;
        const replaced = bound !== null && bound !== sock;
        if (bound !== sock) {
          unbind();
          sock.on(WS_EVENTS.DATE_PLAN_UPDATED, onUpdated);
          sock.on('connect', onConnect);
          bound = sock;
        }
        if (resume || replaced) void refresh();
      } catch {
        // no socket: the plan still loads and changes over REST
      }
    };
    void attach(false);

    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void attach(true);
    });
    const offFocus = navigation.addListener('focus', () => void attach(true));
    return () => {
      cancelled = true;
      appSub.remove();
      offFocus();
      unbind();
    };
  }, [conversationId, refresh, navigation]);

  /** Runs one action; true when it went through. A second call while one runs does nothing. */
  const run = useCallback(
    async <T>(action: () => Promise<T>, onDone: (result: T) => void): Promise<boolean> => {
      if (inFlightRef.current) return false;
      const id = conversationId;
      const token = {};
      inFlightRef.current = token;
      setBusy(true);
      setError(null);
      try {
        const result = await action();
        if (isCurrent(id)) onDone(result);
        return true;
      } catch (err) {
        if (isCurrent(id)) {
          const key = mapDatePlanError(err);
          setError(key);
          // The truth moved under us: show it instead of the stale picture.
          if (key === 'date_not_in_overlap' || key === 'plan_not_open') void refresh();
        }
        return false;
      } finally {
        if (inFlightRef.current === token) {
          inFlightRef.current = null;
          if (isCurrent(id)) setBusy(false);
        }
      }
    },
    [conversationId, isCurrent, refresh]
  );

  const setDates = useCallback(
    (dates: string[]) =>
      run(() => datePlanApi.setAvailability(conversationId, dates), setAvailability),
    [conversationId, run]
  );

  const applyResult = useCallback(
    (result: DatePlanResult) => setPlan((current) => withOwnCheckIn(result.plan, current)),
    []
  );

  const propose = useCallback(
    (input: ProposeDatePlan) => run(() => datePlanApi.propose(conversationId, input), applyResult),
    [conversationId, run, applyResult]
  );

  // Only the other person can answer; a call from the proposer would be refused anyway.
  const canAnswer = plan?.state === 'PROPOSED' && !!myUserId && plan.proposedBy !== myUserId;

  const accept = useCallback(async (): Promise<boolean> => {
    const current = planRef.current;
    if (!current || !canAnswer) return false;
    return run(() => datePlanApi.accept(conversationId, current.id), applyResult);
  }, [conversationId, canAnswer, run, applyResult]);

  const decline = useCallback(async (): Promise<boolean> => {
    const current = planRef.current;
    if (!current || !canAnswer) return false;
    return run(() => datePlanApi.decline(conversationId, current.id), applyResult);
  }, [conversationId, canAnswer, run, applyResult]);

  const cancel = useCallback(
    async (reasonKey?: CancelReasonKey): Promise<boolean> => {
      const current = planRef.current;
      if (!current) return false;
      return run(() => datePlanApi.cancel(conversationId, current.id, reasonKey), applyResult);
    },
    [conversationId, run, applyResult]
  );

  const setCheckIn = useCallback(
    async (at: string): Promise<boolean> => {
      const current = planRef.current;
      if (!current) return false;
      return run(() => datePlanApi.setCheckIn(conversationId, current.id, at), setPlan);
    },
    [conversationId, run]
  );

  const removeCheckIn = useCallback(async (): Promise<boolean> => {
    const current = planRef.current;
    if (!current) return false;
    return run(() => datePlanApi.removeCheckIn(conversationId, current.id), setPlan);
  }, [conversationId, run]);

  return {
    availability,
    plan,
    loading,
    busy,
    error,
    /** The plan is open and the other person proposed it: you may accept or decline. */
    canAnswer,
    clearError: () => setError(null),
    refresh,
    setDates,
    propose,
    accept,
    decline,
    cancel,
    setCheckIn,
    removeCheckIn,
  };
}
