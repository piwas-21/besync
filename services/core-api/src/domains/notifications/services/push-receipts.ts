/**
 * Pure helpers of the Expo push flow: token hashing, receipt-queue entries,
 * message building and ticket reading. No I/O, no Nest.
 *
 * @module Notifications
 */

import * as crypto from 'node:crypto';
import type { ExpoPushMessage, ExpoPushTicket } from 'expo-server-sdk';
import { PUSH_TTL_SECONDS, RECEIPT_MAX_AGE_MS } from './notification-push.types';

/** The message of an error for a log line; non-Error values are stringified. */
export const describeError = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/** One-way id of a push token, safe to keep in the shared queue. */
export const hashToken = (token: string): string =>
  crypto.createHash('sha256').update(token).digest('hex').slice(0, 32);

export interface ReceiptEntry {
  id: string;
  u: string;
  h: string;
  at: number;
}

export interface OpenReceipt {
  member: string;
  id: string;
  userId: string;
  hash: string;
}

export function parseReceiptEntry(member: string): ReceiptEntry | null {
  try {
    const entry = JSON.parse(member) as { id?: unknown; u?: unknown; h?: unknown; at?: unknown };
    if (
      typeof entry.id === 'string' &&
      typeof entry.u === 'string' &&
      typeof entry.h === 'string' &&
      typeof entry.at === 'number'
    ) {
      return { id: entry.id, u: entry.u, h: entry.h, at: entry.at };
    }
  } catch {
    // fall through: dropped as malformed
  }
  return null;
}

/** Split claimed queue members into finished (malformed or too old) and still open. */
export function classifyReceiptMembers(
  members: readonly string[],
  now: number
): { finished: string[]; open: OpenReceipt[] } {
  const finished: string[] = [];
  const open: OpenReceipt[] = [];
  for (const member of members) {
    const entry = parseReceiptEntry(member);
    if (!entry || now - entry.at > RECEIPT_MAX_AGE_MS) {
      finished.push(member);
    } else {
      open.push({ member, id: entry.id, userId: entry.u, hash: entry.h });
    }
  }
  return { finished, open };
}

export function buildPushMessages(
  tokens: readonly string[],
  content: Pick<ExpoPushMessage, 'title' | 'body' | 'data'>
): ExpoPushMessage[] {
  return tokens.map((token) => ({
    to: token,
    title: content.title,
    body: content.body,
    data: content.data,
    sound: 'default',
    priority: 'high',
    ttl: PUSH_TTL_SECONDS,
    channelId: 'default',
  }));
}

/**
 * Sort the tickets of one chunk: ok ones fill `receiptTokens`, DeviceNotRegistered ones fill
 * `deadTokens`; returns the error texts of the rest, for the caller to log.
 */
export function readTickets(
  chunk: readonly ExpoPushMessage[],
  tickets: readonly ExpoPushTicket[],
  receiptTokens: Map<string, string>,
  deadTokens: string[]
): string[] {
  const errors: string[] = [];
  for (const [index, ticket] of tickets.entries()) {
    const token = chunk[index]?.to;
    if (typeof token !== 'string') continue;
    if (ticket.status === 'ok') {
      receiptTokens.set(ticket.id, token);
    } else if (ticket.details?.error === 'DeviceNotRegistered') {
      deadTokens.push(token);
    } else {
      errors.push(String(ticket.details?.error ?? ticket.message));
    }
  }
  return errors;
}
