import type { CancelReasonKey } from '../../api/datePlan';
import type { DatePlanErrorKey, useDatePlan } from '../../hooks/useDatePlan';
import { t, type TranslationKey } from '../../i18n';

/** Everything the date planner UI needs from useDatePlan (the thread owns the hook). */
export type DatePlanner = ReturnType<typeof useDatePlan>;

/** Kind copy for a failed planner action, one dictionary key per error. */
const DATE_ERROR_KEYS: Readonly<Record<DatePlanErrorKey, TranslationKey>> = {
  availability_date_limit: 'dates.error.availabilityDateLimit',
  availability_limit: 'dates.error.availabilityLimit',
  date_not_in_overlap: 'dates.error.dateNotInOverlap',
  plan_not_open: 'dates.error.planNotOpen',
  only_other_can_answer: 'dates.error.onlyOtherCanAnswer',
  conversation_closed: 'dates.error.conversationClosed',
  unknown: 'errors.generic',
};

export const dateErrorMessage = (key: DatePlanErrorKey): string => t(DATE_ERROR_KEYS[key]);

const CANCEL_REASON_KEYS: readonly { key: CancelReasonKey; label: TranslationKey }[] = [
  { key: 'something_came_up', label: 'dates.cancelReason.somethingCameUp' },
  { key: 'reschedule', label: 'dates.cancelReason.reschedule' },
  { key: 'not_feeling_it', label: 'dates.cancelReason.notFeelingIt' },
];

/** The cancel reasons in the app language (built per call, not at module load). */
export const cancelReasons = (): readonly { key: CancelReasonKey; label: string }[] =>
  CANCEL_REASON_KEYS.map((r) => ({ key: r.key, label: t(r.label) }));

export const cancelReasonLabel = (key: string | null | undefined): string | undefined =>
  cancelReasons().find((r) => r.key === key)?.label;
