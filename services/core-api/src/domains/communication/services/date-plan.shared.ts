/**
 * Constants, error codes, the change type and view mapping shared by the date plan service and
 * its helpers (T-071). Pure: no Nest providers, no database access.
 *
 * @module Communication/DatePlanner
 */

import { ConflictException } from '@nestjs/common';
import type { DatePlan } from '../../../../prisma/generated/prisma/client';
import { toMessageResponseDto } from './chat.service';
import { formatDay } from '../date-planner/amsterdam-time';
import type { CancelReasonKey, DateCheckInView, DatePlanView, MessageResponseDto } from '../dto';

export const DATE_PLAN_NOT_OPEN = 'DATE_PLAN_NOT_OPEN';
export const DATE_PLAN_NOT_CONFIRMED = 'DATE_PLAN_NOT_CONFIRMED';
export const DATE_NOT_IN_OVERLAP = 'DATE_NOT_IN_OVERLAP';
export const ONLY_OTHER_CAN_ANSWER = 'ONLY_OTHER_CAN_ANSWER';
export const AVAILABILITY_CHANGE_LIMIT = 'AVAILABILITY_CHANGE_LIMIT';
export const AVAILABILITY_DATE_LIMIT = 'AVAILABILITY_DATE_LIMIT';

/** Changes to one's evenings per user and conversation per Amsterdam day (limits overlap probing). */
export const AVAILABILITY_CHANGES_PER_DAY = 3;
export const AVAILABILITY_LIMIT_WINDOW_MS = 24 * 60 * 60 * 1000;

/** A plan stays readable this long after it was made. */
export const PLAN_READ_DAYS = 14;
/** A check-in may be set from the start of the date up to this long after it. */
export const CHECK_IN_WINDOW_MS = 6 * 60 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;
/** System messages fade with the rest of the chat. */
export const MESSAGE_EXPIRY_MS = 24 * 60 * 60 * 1000;

export interface DatePlanChange {
  plan: DatePlanView;
  message: MessageResponseDto;
  /** Both participants, for the socket event. */
  participantIds: [string, string];
  /** The person who made the change (the one who is never pushed). */
  actorId: string;
}

export type PlanWithCheckIns = DatePlan & { checkIns?: { at: Date; sentAt: Date | null }[] };

export function conflict(message: string, code: string): ConflictException {
  return new ConflictException({ statusCode: 409, error: 'Conflict', message, code });
}

/** A plan as the API returns it. `checkIn` is only filled in for the caller's own row. */
export function toDatePlanView(plan: PlanWithCheckIns, withCheckIn: boolean): DatePlanView {
  const view: DatePlanView = {
    id: plan.id,
    conversationId: plan.conversationId,
    proposedBy: plan.proposerId,
    state: plan.state,
    date: formatDay(plan.date),
    time: plan.time,
    startsAt: plan.startsAt.toISOString(),
    place: plan.place,
    note: plan.note ?? null,
    cancelReasonKey: (plan.cancelReasonKey as CancelReasonKey | null) ?? null,
    cancelledBy: plan.cancelledBy ?? null,
    createdAt: plan.createdAt.toISOString(),
    updatedAt: plan.updatedAt.toISOString(),
  };
  if (!withCheckIn) return view;
  const own = plan.checkIns?.[0];
  const checkIn: DateCheckInView | null = own
    ? { at: own.at.toISOString(), sent: own.sentAt !== null }
    : null;
  return { ...view, checkIn };
}

/** The result of a plan change, without any check-in. */
export function toDatePlanChange(
  plan: DatePlan,
  message: Parameters<typeof toMessageResponseDto>[0],
  userId: string,
  otherUserId: string
): DatePlanChange {
  return {
    plan: toDatePlanView(plan, false),
    message: toMessageResponseDto(message),
    participantIds: [userId, otherUserId],
    actorId: userId,
  };
}
