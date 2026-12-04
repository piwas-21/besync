/**
 * useDatePlan
 * Availability, the (single) date plan of a conversation and the actions on it.
 * Listens to `date_plan_updated` so the other person's answer shows up live.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  datePlanApi,
  type Availability,
  type CancelReasonKey,
  type DatePlan,
  type DatePlanResult,
  type ProposeDatePlan,
} from '../api/datePlan';
import { mapDatePlanError, withOwnCheckIn, type DatePlanErrorKey } from './datePlanModel';
import { useDatePlanLive } from './useDatePlanLive';

export { mapDatePlanError, type DatePlanErrorKey } from './datePlanModel';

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
  planRef.current = plan;

  const isCurrent = useCallback((id: string) => conversationRef.current === id, []);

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

  // Live updates over the shared chat socket (`date_plan_updated`), rebound on foreground and focus.
  useDatePlanLive(conversationId, refresh, setPlan);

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

  const accept = useCallback((): Promise<boolean> => {
    const current = planRef.current;
    if (!current || !canAnswer) return Promise.resolve(false);
    return run(() => datePlanApi.accept(conversationId, current.id), applyResult);
  }, [conversationId, canAnswer, run, applyResult]);

  const decline = useCallback((): Promise<boolean> => {
    const current = planRef.current;
    if (!current || !canAnswer) return Promise.resolve(false);
    return run(() => datePlanApi.decline(conversationId, current.id), applyResult);
  }, [conversationId, canAnswer, run, applyResult]);

  const cancel = useCallback(
    (reasonKey?: CancelReasonKey): Promise<boolean> => {
      const current = planRef.current;
      if (!current) return Promise.resolve(false);
      return run(() => datePlanApi.cancel(conversationId, current.id, reasonKey), applyResult);
    },
    [conversationId, run, applyResult]
  );

  const setCheckIn = useCallback(
    (at: string): Promise<boolean> => {
      const current = planRef.current;
      if (!current) return Promise.resolve(false);
      return run(() => datePlanApi.setCheckIn(conversationId, current.id, at), setPlan);
    },
    [conversationId, run]
  );

  const removeCheckIn = useCallback((): Promise<boolean> => {
    const current = planRef.current;
    if (!current) return Promise.resolve(false);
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
