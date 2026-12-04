/**
 * Pure helpers, constants and types of the chat gateway (no Nest providers).
 *
 * @module Communication/Chat
 */

import type { Socket } from 'socket.io';
import type { Logger } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CONVERSATION_UNAVAILABLE } from '../services/chat.service';
import { SendMessageDto } from '../dto';

export const VALIDATION_FAILED = 'VALIDATION_FAILED';

// WebSocket events
export const WS_EVENTS = {
  // Client -> Server
  JOIN_CONVERSATION: 'join_conversation',
  LEAVE_CONVERSATION: 'leave_conversation',
  SEND_MESSAGE: 'send_message',
  MARK_READ: 'mark_read',
  TYPING: 'typing',
  /** `{ foreground: boolean }`: whether the app is in the foreground. Default false. */
  APP_STATE: 'app_state',

  // Server -> Client
  NEW_MESSAGE: 'new_message',
  MESSAGE_READ: 'message_read',
  USER_TYPING: 'user_typing',
  USER_ONLINE: 'user_online',
  USER_OFFLINE: 'user_offline',
  /** T-073: `{ conversationId, closedBy, message }`: the conversation was closed kindly. */
  CONVERSATION_CLOSED: 'conversation_closed',
  /** T-071: `{ conversationId, plan, message? }`: the date plan changed (proposed, answered, cancelled). */
  DATE_PLAN_UPDATED: 'date_plan_updated',
  ERROR: 'error',
} as const;

/** How long a cluster-wide socket lookup may take before this instance's own sockets are used. */
export const FETCH_SOCKETS_TIMEOUT_MS = 1500;

/** Sent on `error` just before the server closes the sockets of a suspended/banned user. */
export const ACCOUNT_RESTRICTED = 'ACCOUNT_RESTRICTED';

/** Sent on `error` just before the server closes the sockets of a logged-out / revoked session. */
export const SESSION_REVOKED = 'SESSION_REVOKED';

export interface AuthenticatedSocket extends Socket {
  userId?: string;
}

/**
 * The global HTTP ValidationPipe does not reach gateways, and a pipe that throws before the
 * handler would leave the client's ack unanswered. So `send_message` is validated inside the
 * handler: unknown properties are stripped, a bad payload yields an error message or null.
 */
export async function parseSendMessage(
  data: unknown
): Promise<{ dto: SendMessageDto } | { error: string }> {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return { error: 'Invalid message' };
  }
  const dto = plainToInstance(SendMessageDto, data);
  const errors = await validate(dto, { whitelist: true });
  if (errors.length > 0) {
    const message = errors.flatMap((e) => Object.values(e.constraints ?? {})).join('; ');
    return { error: message || 'Invalid message' };
  }
  return { dto };
}

/** Message of a caught value, when it has one (caught values are `unknown`). */
export function messageOf(error: unknown): string | undefined {
  return (error as { message?: string } | null | undefined)?.message;
}

/** Stable machine-readable code for the mobile client. */
export function errorCode(error: unknown): string {
  const response = (error as { getResponse?: () => unknown } | null)?.getResponse?.();
  const code =
    typeof response === 'object' ? (response as { code?: string } | null)?.code : undefined;
  return code || CONVERSATION_UNAVAILABLE;
}

/**
 * Expected refusals (blocked, not a participant, match closed, invalid payload: an HttpException
 * below 500) are normal traffic: WARN, so error dashboards only show unexpected failures.
 */
export function logSendFailure(logger: Logger, error: unknown): void {
  const failure = error as { getStatus?: () => number; message?: string } | null;
  const status = typeof failure?.getStatus === 'function' ? failure.getStatus() : undefined;
  const expected = status !== undefined && status < 500;
  const message = `Send message ${expected ? 'refused' : 'error'}: ${failure?.message}`;
  if (expected) {
    logger.warn(message);
  } else {
    logger.error(message);
  }
}

/** Extract the JWT from a socket handshake: Authorization header first, then `?token=`. */
export function extractToken(client: Pick<Socket, 'handshake'>): string | null {
  const authHeader = client.handshake.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    return authHeader.substring(7);
  }
  const token = client.handshake.query.token;
  return typeof token === 'string' ? token : null;
}
