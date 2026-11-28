import type { CancelReasonKey } from '../../api/datePlan';
import type { DatePlanErrorKey, useDatePlan } from '../../hooks/useDatePlan';

/** Everything the date planner UI needs from useDatePlan (the thread owns the hook). */
export type DatePlanner = ReturnType<typeof useDatePlan>;

/** Kind copy for a failed planner action. */
export const DATE_ERROR_COPY: Readonly<Record<DatePlanErrorKey, string>> = {
  availability_limit: 'You can change your evenings 3 times a day. Try again tomorrow.',
  date_not_in_overlap: 'That evening is no longer free for both of you. Pick another one.',
  plan_not_open: 'This plan changed in the meantime. Here is the latest.',
  only_other_can_answer: 'Only the other person can answer this plan.',
  conversation_closed: 'This chat is closed, so a date cannot be planned here.',
  unknown: 'Something went wrong. Please try again.',
};

export const CANCEL_REASONS: readonly { key: CancelReasonKey; label: string }[] = [
  { key: 'something_came_up', label: 'Something came up' },
  { key: 'reschedule', label: 'Can we pick another day?' },
  { key: 'not_feeling_it', label: 'I am not feeling it' },
];

export const cancelReasonLabel = (key: string | null | undefined): string | undefined =>
  CANCEL_REASONS.find((r) => r.key === key)?.label;
