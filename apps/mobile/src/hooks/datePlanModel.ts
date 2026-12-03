/** Pure parts of `useDatePlan`: the error keys a failed request maps to, and merging a plan update. */
import { getApiErrorCode } from '../api/apiError';
import type { DatePlan } from '../api/datePlan';

/** Why the last action failed; the screen turns the key into kind copy. */
export type DatePlanErrorKey =
  | 'availability_limit'
  | 'availability_date_limit'
  | 'date_not_in_overlap'
  | 'plan_not_open'
  | 'only_other_can_answer'
  | 'conversation_closed'
  | 'unknown';

export interface DatePlanUpdatedPayload {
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
export const withOwnCheckIn = (incoming: DatePlan, current: DatePlan | null): DatePlan =>
  current && current.id === incoming.id && current.checkIn
    ? { ...incoming, checkIn: current.checkIn }
    : incoming;
