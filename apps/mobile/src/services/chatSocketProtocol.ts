/**
 * The wire contract of the chat socket: event names (mirroring services/core-api WS_EVENTS), the
 * ack shape, and emitting with an ack and a timeout. No connection state: that lives in `chatSocket.ts`.
 */
import type { Socket } from 'socket.io-client';

// Mirrors services/core-api WS_EVENTS
export const WS_EVENTS = {
  JOIN_CONVERSATION: 'join_conversation',
  LEAVE_CONVERSATION: 'leave_conversation',
  SEND_MESSAGE: 'send_message',
  MARK_READ: 'mark_read',
  TYPING: 'typing',
  /** `{ foreground: boolean }`. Server default is false for every new connection. */
  APP_STATE: 'app_state',
  NEW_MESSAGE: 'new_message',
  MESSAGE_READ: 'message_read',
  USER_TYPING: 'user_typing',
  /** `{ conversationId, closedBy, message }`: a conversation was closed kindly. */
  CONVERSATION_CLOSED: 'conversation_closed',
  /** `{ conversationId, plan, message? }`: the date plan changed (never carries a check-in). */
  DATE_PLAN_UPDATED: 'date_plan_updated',
  ERROR: 'error',
} as const;

export interface SocketAck {
  success?: boolean;
  error?: string;
  /** Stable refusal code, e.g. CONVERSATION_UNAVAILABLE. */
  code?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  message?: any;
}

/** The server answered the event with `{ error }` (as opposed to a timeout/transport failure). */
export class SocketAckError extends Error {
  /** Stable machine-readable reason from the server, e.g. 'CONVERSATION_UNAVAILABLE'. */
  readonly code?: string;

  constructor(message: string, code?: string) {
    super(message);
    this.name = 'SocketAckError';
    this.code = code;
  }
}

const ACK_TIMEOUT_MS = 10000;

/** Emit with an ack and a timeout; rejects with SocketAckError for server errors. */
export const emitWithAck = (
  sock: Socket,
  event: string,
  payload: unknown
): Promise<SocketAck> =>
  new Promise((resolve, reject) => {
    sock.timeout(ACK_TIMEOUT_MS).emit(event, payload, (err: Error | null, ack: SocketAck) => {
      if (err) return reject(new Error('Request timed out'));
      if (ack?.error) return reject(new SocketAckError(ack.error, ack.code));
      resolve(ack ?? {});
    });
  });
