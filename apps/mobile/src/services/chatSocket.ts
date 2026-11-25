/**
 * BeSync Chat Socket
 * Singleton Socket.IO client for the /chat namespace.
 * Native: JWT via handshake `auth` + Authorization header.
 * Web: browsers cannot set WebSocket headers, so the JWT goes in `?token=`.
 */

import { Platform } from 'react-native';
import { io, Socket } from 'socket.io-client';
import { storage } from '../utils/storage';
import { API_BASE_URL, AUTH_TOKEN_KEY } from '../constants';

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

// API_BASE_URL is `http(s)://host[:port]/api/v1`; the namespace lives at the origin root.
const SOCKET_ORIGIN = API_BASE_URL.replace(/\/api\/v\d+\/?$/, '');
const ACK_TIMEOUT_MS = 10000;
const IS_WEB = Platform.OS === 'web';

let socket: Socket | null = null;
let pending: Promise<Socket> | null = null;
let epoch = 0; // bumped on disconnect so an in-flight creation cannot resurrect a torn-down socket

const applyToken = (sock: Socket, token: string): void => {
  sock.auth = { token };
  if (IS_WEB) {
    sock.io.opts.query = { token };
  } else {
    sock.io.opts.extraHeaders = { Authorization: `Bearer ${token}` };
  }
};

const createSocket = async (): Promise<Socket> => {
  const startEpoch = epoch;
  const token = await storage.getItem(AUTH_TOKEN_KEY);
  if (!token || startEpoch !== epoch) throw new Error('Not authenticated');

  const created = io(`${SOCKET_ORIGIN}/chat`, {
    transports: ['websocket'],
    autoConnect: false,
    auth: { token },
    ...(IS_WEB ? { query: { token } } : { extraHeaders: { Authorization: `Bearer ${token}` } }),
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10000,
  });

  // Pick up a refreshed token on every reconnect attempt; without one, drop the socket
  // so the next getChatSocket() builds a fresh one (or fails as unauthenticated).
  created.io.on('reconnect_attempt', async () => {
    const fresh = await storage.getItem(AUTH_TOKEN_KEY);
    if (fresh) {
      applyToken(created, fresh);
    } else if (socket === created) {
      disconnectChatSocket();
    }
  });
  socket = created;
  return created;
};

/** Returns the shared socket, creating it once even under concurrent callers. */
export const getChatSocket = async (): Promise<Socket> => {
  if (socket) return socket;
  if (!pending) {
    pending = createSocket().finally(() => {
      pending = null;
    });
  }
  return pending;
};

/** Tear the socket down (call on logout / expired session). */
export const disconnectChatSocket = (): void => {
  epoch += 1;
  if (socket) {
    socket.removeAllListeners();
    socket.io.removeAllListeners();
    socket.disconnect();
    socket = null;
  }
};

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
