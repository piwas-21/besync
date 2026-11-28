/**
 * BeSync Chat Socket
 * Singleton Socket.IO client for the /chat namespace.
 * Native: JWT via handshake `auth` + Authorization header.
 * Web: browsers cannot set WebSocket headers, so the JWT goes in `?token=`.
 */

import { Platform } from 'react-native';
import { io, Socket } from 'socket.io-client';
import { API_BASE_URL } from '../constants';
import { getFreshAccessToken, isRefreshRejected, refreshAccessToken } from '../api/tokenRefresh';
import { endSession, isLoggingOut } from '../api/sessionEvents';
import { appInfoAuth, isUpdateRequired, isUpdateRequiredCode, markUpdateRequired } from '../api/appVersion';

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

// API_BASE_URL is `http(s)://host[:port]/api/v1`; the namespace lives at the origin root.
const SOCKET_ORIGIN = API_BASE_URL.replace(/\/api\/v\d+\/?$/, '');
const ACK_TIMEOUT_MS = 10000;
const IS_WEB = Platform.OS === 'web';

let socket: Socket | null = null;
let pending: Promise<Socket> | null = null;
let epoch = 0; // bumped on disconnect so an in-flight creation cannot resurrect a torn-down socket

/** Sockets that gave up (session ended / auth recovery exhausted): never handed out again. */
const deadSockets = new WeakSet<Socket>();

/** Forced refresh + reconnect attempts after a server-side disconnect, before giving up. */
const MAX_AUTH_RECOVERIES = 3;
/** The counter resets only after the connection has stayed up this long (the server accepts the
 * TCP/namespace connection and THEN rejects a bad token, so "connected" alone proves nothing). */
const STABLE_CONNECTION_MS = 10_000;
const RECOVERY_RETRY_MS = 2_000;

const applyToken = (sock: Socket, token: string): void => {
  sock.auth = { token, ...appInfoAuth() };
  if (IS_WEB) {
    sock.io.opts.query = { token };
  } else {
    sock.io.opts.extraHeaders = { Authorization: `Bearer ${token}` };
  }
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

/** Mark a socket dead and drop it, so the next getChatSocket() builds a fresh one. */
const retireSocket = (dead: Socket): void => {
  deadSockets.add(dead);
  if (socket === dead) {
    disconnectChatSocket();
  } else {
    dead.removeAllListeners();
    dead.io.removeAllListeners();
    dead.disconnect();
  }
};

const createSocket = async (): Promise<Socket> => {
  const startEpoch = epoch;
  // Refreshes first when the access token expires within 60 s (single-flight).
  const token = await getFreshAccessToken();
  if (!token || startEpoch !== epoch) throw new Error('Not authenticated');

  const created = io(`${SOCKET_ORIGIN}/chat`, {
    transports: ['websocket'],
    autoConnect: false,
    auth: { token, ...appInfoAuth() },
    ...(IS_WEB ? { query: { token } } : { extraHeaders: { Authorization: `Bearer ${token}` } }),
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10000,
  });

  let recoveries = 0;
  let stableTimer: ReturnType<typeof setTimeout> | null = null;
  const clearStableTimer = () => {
    if (stableTimer) clearTimeout(stableTimer);
    stableTimer = null;
  };

  // The server does not auto-reconnect after it closed the socket itself ('io server disconnect':
  // revoked / expired / replaced token). Force a refresh, hand the socket the new token and
  // connect again, a bounded number of times; then retire the socket.
  const recover = async (): Promise<void> => {
    if (isLoggingOut()) return; // this device is logging out: never present the token being revoked
    if (socket !== created || deadSockets.has(created)) return;
    if (recoveries >= MAX_AUTH_RECOVERIES) {
      retireSocket(created);
      return;
    }
    recoveries += 1;
    try {
      const fresh = await refreshAccessToken();
      if (socket !== created || deadSockets.has(created)) return;
      applyToken(created, fresh);
      created.connect();
    } catch (error) {
      if (isRefreshRejected(error)) {
        // The refresh was refused: the session is over. End it through the same path as the REST
        // client (clear tokens, close the socket, tell AuthContext) so nothing keeps retrying.
        retireSocket(created);
        void endSession();
      } else if (isUpdateRequired()) {
        // This build is too old: the update screen blocks the app, retrying cannot help.
        // Tokens are kept (no session teardown).
        retireSocket(created);
      } else {
        // Offline / server error: try again shortly (bounded by the recovery counter).
        setTimeout(() => void recover(), RECOVERY_RETRY_MS * recoveries);
      }
    }
  };

  // Socket.IO is already retrying by itself ('active'): only make sure the next attempt carries
  // a fresh token. When it gave up (e.g. the server refused the handshake) recover explicitly.
  created.on('connect_error', (err?: { data?: unknown }) => {
    if (isUpdateRequiredCode(err?.data)) {
      // The server refuses this app version: retrying cannot help.
      markUpdateRequired();
      retireSocket(created);
      return;
    }
    if (isLoggingOut()) return;
    if (created.active) {
      void getFreshAccessToken()
        .then((fresh) => {
          if (fresh && socket === created) applyToken(created, fresh);
        })
        .catch(() => undefined);
    } else {
      void recover();
    }
  });

  created.on('connect', () => {
    clearStableTimer();
    stableTimer = setTimeout(() => {
      recoveries = 0;
    }, STABLE_CONNECTION_MS);
  });

  created.on('disconnect', (reason) => {
    clearStableTimer();
    if (reason === 'io server disconnect') void recover();
  });

  // Pick up a refreshed token on every reconnect attempt (refreshing first when it is about to
  // expire); without a session, retire the socket so getChatSocket() fails as unauthenticated.
  created.io.on('reconnect_attempt', async () => {
    if (isLoggingOut()) return; // this device is logging out: never present the token being revoked
    try {
      const fresh = await getFreshAccessToken();
      if (socket !== created) return;
      if (fresh) {
        applyToken(created, fresh);
      } else {
        // no session (nothing stored, or the refresh was refused): end it, do not retry
        retireSocket(created);
        void endSession();
      }
    } catch {
      // Transient refresh failure: keep trying with the token we have.
    }
  });
  socket = created;
  return created;
};

/** Returns the shared socket, creating it once even under concurrent callers. */
export const getChatSocket = async (): Promise<Socket> => {
  if (socket && !deadSockets.has(socket)) return socket;
  if (socket) disconnectChatSocket(); // dead: never hand it out again
  if (!pending) {
    pending = createSocket().finally(() => {
      pending = null;
    });
  }
  return pending;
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
