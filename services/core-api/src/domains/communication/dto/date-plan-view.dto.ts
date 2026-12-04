/**
 * Date planner keys and views (T-071)
 *
 * @module Communication/DatePlanner
 */

import type { MessageResponseDto } from './chat-response.dto';

/** Why a plan was cancelled; the kind wording is rendered by the app from the key. */
export const CANCEL_REASON_KEYS = ['something_came_up', 'not_feeling_it', 'reschedule'] as const;
export type CancelReasonKey = (typeof CANCEL_REASON_KEYS)[number];

/** Keys of the system messages the date planner writes into the chat. */
export const DATE_SYSTEM_KEYS = {
  proposed: 'date_proposed',
  confirmed: 'date_confirmed',
  declined: 'date_declined',
  cancelled: 'date_cancelled',
} as const;

/** What the caller sees of their own check-in. */
export class DateCheckInView {
  at!: string;
  sent!: boolean;
}

/** A plan as both participants see it; `checkIn` is only ever the caller's own. */
export class DatePlanView {
  id!: string;
  conversationId!: string;
  proposedBy!: string;
  state!: 'PROPOSED' | 'CONFIRMED' | 'DECLINED' | 'CANCELLED';
  /** YYYY-MM-DD, Europe/Amsterdam */
  date!: string;
  /** HH:mm, Europe/Amsterdam */
  time!: string;
  startsAt!: string;
  place!: string;
  note!: string | null;
  cancelReasonKey!: CancelReasonKey | null;
  cancelledBy!: string | null;
  createdAt!: string;
  updatedAt!: string;
  checkIn?: DateCheckInView | null;
}

/** `{ myDates, overlap }`; the other person's own set is never part of it. */
export class AvailabilityView {
  myDates!: string[];
  overlap!: string[];
}

/** Payload of the `date_plan_updated` socket event (no check-in: it is per user). */
export class DatePlanUpdatedPayload {
  conversationId!: string;
  plan!: DatePlanView;
  /** The system message written into the chat, when the change has one. */
  message?: MessageResponseDto;
}
