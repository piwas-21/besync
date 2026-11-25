/**
 * BeSync Chat Socket
 * Singleton Socket.IO client for the /chat namespace.
 * Authenticates with the stored JWT (handshake `auth` + Authorization header).
 */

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
  NEW_MESSAGE: 'new_message',
  MESSAGE_READ: 'message_read',
  USER_TYPING: 'user_typing',
  ERROR: 'error',
} as const;

export interface SocketAck {
  success?: boolean;
  error?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  message?: any;
}

// API_BASE_URL is `http(s)://host[:port]/api/v1`; the namespace lives at the origin root.
const SOCKET_ORIGIN = API_BASE_URL.replace(/\/api\/v\d+\/?$/, '');
const ACK_TIMEOUT_MS = 10000;

let socket: Socket | null = null;

export const getChatSocket = async (): Promise<Socket> => {
  if (socket) return socket;
  const token = await storage.getItem(AUTH_TOKEN_KEY);
  if (!token) throw new Error('Not authenticated');

  const created = io(`${SOCKET_ORIGIN}/chat`, {
    transports: ['websocket'],
    autoConnect: false,
    auth: { token },
    // The server reads the Authorization header or ?token=; send the query form too
    // because browsers (Expo web) cannot set WebSocket headers.
    query: { token },
    extraHeaders: { Authorization: `Bearer ${token}` },
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10000,
  });
  // Pick up a refreshed token on every reconnect attempt.
  created.io.on('reconnect_attempt', async () => {
    const fresh = await storage.getItem(AUTH_TOKEN_KEY);
    if (fresh) {
      created.auth = { token: fresh };
      created.io.opts.query = { token: fresh };
    } else {
      disconnectChatSocket();
    }
  });
  socket = created;
  return created;
};

/** Tear the socket down (call on logout). */
export const disconnectChatSocket = (): void => {
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }
};

/** Emit with an ack and a timeout; rejects with the server's error string. */
export const emitWithAck = (
  sock: Socket,
  event: string,
  payload: unknown
): Promise<SocketAck> =>
  new Promise((resolve, reject) => {
    sock.timeout(ACK_TIMEOUT_MS).emit(event, payload, (err: Error | null, ack: SocketAck) => {
      if (err) return reject(new Error('Request timed out'));
      if (ack?.error) return reject(new Error(ack.error));
      resolve(ack ?? {});
    });
  });
