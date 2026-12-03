/**
 * Constants and event shapes of the Expo push service. Kept apart from
 * NotificationsService so the service file stays small; the service re-exports
 * everything here under its original names.
 *
 * @module Notifications
 */

import type { Expo } from 'expo-server-sdk';
import type { DatePlanPushKind } from '../notification-content';

export const EXPO_PUSH_CLIENT = 'EXPO_PUSH_CLIENT';

/** The slice of the Expo SDK client this service uses (easy to fake in tests). */
export type ExpoPushClient = Pick<
  Expo,
  | 'chunkPushNotifications'
  | 'sendPushNotificationsAsync'
  | 'chunkPushNotificationReceiptIds'
  | 'getPushNotificationReceiptsAsync'
>;

/** Expo recommends checking receipts ~15 minutes after sending. */
export const RECEIPT_CHECK_DELAY_MS = 15 * 60 * 1000;
/** How often each instance looks for receipt checks that are due. */
export const RECEIPT_POLL_INTERVAL_MS = 60 * 1000;
/** A claimed entry that was not finished (crash, Expo error) is retried after this long. */
export const RECEIPT_CLAIM_LEASE_MS = 5 * 60 * 1000;
/** Expo keeps receipts for 24h; older entries are dropped instead of retried. */
export const RECEIPT_MAX_AGE_MS = 24 * 60 * 60 * 1000;
export const RECEIPT_BATCH_SIZE = 500;
/** A push goes to the most recently used devices of a user, at most this many. */
export const MAX_DEVICES_PER_PUSH = 20;
export const RECEIPT_QUEUE = 'push-receipts';
export const PUSH_TTL_SECONDS = 24 * 60 * 60; // matches the 24h message expiry
export const EXPO_TOKEN_SHAPE = /^(Exponent|Expo)PushToken\[[^\]\s]+\]$/;

export interface NewMessageEvent {
  conversationId: string;
  senderId: string;
  /**
   * Users who are watching this conversation right now: a socket in the room that
   * also reported foreground. Anyone else gets a push.
   */
  presentUserIds: readonly string[];
}

export interface DatePlanPushEvent {
  conversationId: string;
  planId: string;
  kind: DatePlanPushKind;
  /** The person who proposed, answered or cancelled; the other participant is notified. */
  actorId: string;
  /** Same meaning as in {@link NewMessageEvent}. */
  presentUserIds: readonly string[];
}

export interface ConversationClosedPushEvent {
  conversationId: string;
  /** The person who closed the conversation; the other participant is notified. */
  closedBy: string;
  /** Same meaning as in {@link NewMessageEvent}. */
  presentUserIds: readonly string[];
}
