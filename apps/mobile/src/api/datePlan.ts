/**
 * Date planner API (T-071): availability, one plan per conversation, check-in.
 * Base path: /chat/conversations/:conversationId. Days are YYYY-MM-DD in Europe/Amsterdam,
 * times HH:mm in the same zone. Every call can answer 404 (not a participant) or
 * 409 CONVERSATION_CLOSED.
 */

import apiClient from './client';
import type { Message } from './chat';

export type DatePlanState = 'PROPOSED' | 'CONFIRMED' | 'DECLINED' | 'CANCELLED';
export type CancelReasonKey = 'something_came_up' | 'not_feeling_it' | 'reschedule';

export interface DatePlan {
  id: string;
  conversationId: string;
  proposedBy: string;
  state: DatePlanState;
  /** YYYY-MM-DD, Europe/Amsterdam */
  date: string;
  /** HH:mm, Europe/Amsterdam */
  time: string;
  /** ISO instant of the start. */
  startsAt: string;
  place: string;
  note: string | null;
  cancelReasonKey: CancelReasonKey | null;
  cancelledBy: string | null;
  createdAt: string;
  updatedAt: string;
  /** Only ever your own check-in; never part of a socket payload. */
  checkIn?: { at: string; sent: boolean } | null;
}

export interface Availability {
  /** Your free evenings. */
  myDates: string[];
  /** Evenings both of you are free. */
  overlap: string[];
}

/** A plan plus the system message that was written into the chat, when the change has one. */
export interface DatePlanResult {
  plan: DatePlan;
  message?: Message;
}

export interface ProposeDatePlan {
  date: string;
  time: string;
  place: string;
  note?: string;
}

const base = (conversationId: string): string => `/chat/conversations/${conversationId}`;
const planPath = (conversationId: string, planId: string): string =>
  `${base(conversationId)}/date-plan/${planId}`;

export const datePlanApi = {
  getAvailability: async (conversationId: string): Promise<Availability> => {
    const response = await apiClient.get<Availability>(`${base(conversationId)}/availability`);
    return response.data;
  },

  /** 1 to 7 evenings. 429 AVAILABILITY_CHANGE_LIMIT when changed too often. */
  setAvailability: async (conversationId: string, dates: string[]): Promise<Availability> => {
    const response = await apiClient.put<Availability>(`${base(conversationId)}/availability`, {
      dates,
    });
    return response.data;
  },

  getPlan: async (conversationId: string): Promise<DatePlan | null> => {
    const response = await apiClient.get<{ plan: DatePlan | null }>(
      `${base(conversationId)}/date-plan`
    );
    return response.data.plan;
  },

  /** The date must be in the overlap (409 DATE_NOT_IN_OVERLAP otherwise). */
  propose: async (conversationId: string, input: ProposeDatePlan): Promise<DatePlanResult> => {
    const response = await apiClient.post<DatePlanResult>(
      `${base(conversationId)}/date-plan`,
      input
    );
    return response.data;
  },

  /** Only the other person can answer (409 ONLY_OTHER_CAN_ANSWER / DATE_PLAN_NOT_OPEN). */
  accept: async (conversationId: string, planId: string): Promise<DatePlanResult> => {
    const response = await apiClient.post<DatePlanResult>(
      `${planPath(conversationId, planId)}/accept`
    );
    return response.data;
  },

  decline: async (conversationId: string, planId: string): Promise<DatePlanResult> => {
    const response = await apiClient.post<DatePlanResult>(
      `${planPath(conversationId, planId)}/decline`
    );
    return response.data;
  },

  cancel: async (
    conversationId: string,
    planId: string,
    reasonKey?: CancelReasonKey
  ): Promise<DatePlanResult> => {
    const response = await apiClient.post<DatePlanResult>(
      `${planPath(conversationId, planId)}/cancel`,
      reasonKey ? { reasonKey } : {}
    );
    return response.data;
  },

  /** `at`: ISO time with an offset (Z or +HH:MM), between the start and 6 hours later. */
  setCheckIn: async (conversationId: string, planId: string, at: string): Promise<DatePlan> => {
    const response = await apiClient.put<{ plan: DatePlan }>(
      `${planPath(conversationId, planId)}/check-in`,
      { at }
    );
    return response.data.plan;
  },

  removeCheckIn: async (conversationId: string, planId: string): Promise<DatePlan> => {
    const response = await apiClient.delete<{ plan: DatePlan }>(
      `${planPath(conversationId, planId)}/check-in`
    );
    return response.data.plan;
  },
};
