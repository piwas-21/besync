/**
 * Chat WebSocket Gateway
 *
 * Real-time messaging using Socket.IO
 * Handles: message sending, typing indicators, read receipts
 *
 * @module Communication/Chat
 */

import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger, UseFilters } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { SentryWsExceptionFilter } from '../../../common/monitoring/ws-exception-filter';
import { JwtService } from '@nestjs/jwt';
import { ChatService, CONVERSATION_UNAVAILABLE } from '../services/chat.service';
import { TokenBlacklistService } from '../../../common/redis/token-blacklist.service';
import { SafetyEventsService } from '../../safety/services/safety-events.service';
import { AuthService } from '../../identity/services/auth.service';
import { SessionEventsService } from '../../identity/services/session-events.service';
import { resolveCorsOrigins } from '../../identity/config/runtime-env';
import {
  APP_UPDATE_MESSAGE,
  APP_UPDATE_REQUIRED,
  AppVersionPolicy,
} from '../../../common/app-version/app-version.policy';
import { NotificationsService } from '../../notifications/services/notifications.service';
import type { DatePlanPushKind } from '../../notifications/notification-content';
import {
  SendMessageDto,
  MarkReadDto,
  TypingIndicatorDto,
  JoinConversationDto,
  ConversationClosedDto,
  DatePlanUpdatedPayload,
} from '../dto';

export const VALIDATION_FAILED = 'VALIDATION_FAILED';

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
function messageOf(error: unknown): string | undefined {
  return (error as { message?: string } | null | undefined)?.message;
}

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

interface AuthenticatedSocket extends Socket {
  userId?: string;
}

@WebSocketGateway({
  namespace: '/chat',
  cors: {
    // Same list as REST (CORS_ORIGINS). A function, so it reads the env when a request
    // arrives (after ConfigModule loaded .env), not when this decorator runs at import.
    origin: (
      origin: string | undefined,
      callback: (error: Error | null, allow?: boolean) => void
    ) => callback(null, !origin || resolveCorsOrigins(process.env).includes(origin)),
    credentials: true,
  },
})
@UseFilters(SentryWsExceptionFilter)
export class ChatGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(ChatGateway.name);

  // No per-process socket registry: with several instances a user's sockets are spread over
  // them, so "is the user online" is answered from the room `user:<id>` through the adapter
  // (fetchSockets covers every instance).

  constructor(
    private readonly chatService: ChatService,
    private readonly jwtService: JwtService,
    private readonly tokenBlacklist: TokenBlacklistService,
    private readonly safetyEvents: SafetyEventsService,
    private readonly notifications: NotificationsService,
    private readonly authService: AuthService,
    private readonly sessionEvents: SessionEventsService,
    private readonly appVersion: AppVersionPolicy
  ) {}

  afterInit(server?: Pick<Server, 'use'>) {
    // Forced update: an app build below the minimum is refused during the handshake, so the
    // client gets `connect_error` with `err.data.code` APP_UPDATE_REQUIRED (no session is created)
    server?.use((socket, next) => this.checkAppVersion(socket, next));
    // The three listeners below run on EVERY instance (the events travel through Redis in a
    // cluster), so each acts on its own sockets only (`server.local`); using the cluster-wide
    // operators here would make every instance repeat the action on every socket.
    // When a block happens, evict both users from that conversation's room
    this.safetyEvents.onUserBlocked(({ blockerUserId, blockedUserId }) => {
      void this.evictFromConversation(blockerUserId, blockedUserId);
    });
    // When an admin suspends/bans a user, close every socket they have open
    this.safetyEvents.onUserRestricted(({ userId }) => {
      this.disconnectUser(userId);
    });
    // Logout / logout-everywhere / password reset: close the sockets of the ended session(s)
    this.sessionEvents.onSessionRevoked(({ userId, sessionId }) => {
      void this.disconnectSession(userId, sessionId);
    });
    this.logger.log('Chat WebSocket Gateway initialized');
  }

  /**
   * Socket.IO handshake middleware: `auth.appVersion` / `auth.appPlatform` below the minimum
   * supported version refuse the connection with `{ code: APP_UPDATE_REQUIRED, minVersion }` as
   * the error data. A missing or unparseable version is allowed.
   */
  checkAppVersion(client: Pick<Socket, 'handshake'>, next: (error?: Error) => void) {
    const auth = (client.handshake?.auth ?? {}) as Record<string, unknown>;
    const verdict = this.appVersion.check(auth.appVersion, auth.appPlatform);
    if (!verdict.blocked) {
      next();
      return;
    }
    this.logger.warn(`Connection refused: app below minimum version ${verdict.minVersion}`);
    const error = new Error(APP_UPDATE_MESSAGE) as Error & { data?: unknown };
    error.data = { code: APP_UPDATE_REQUIRED, minVersion: verdict.minVersion };
    next(error);
  }

  /**
   * Handle client connection
   */
  async handleConnection(client: AuthenticatedSocket) {
    try {
      // Extract token from handshake
      const token = this.extractToken(client);
      if (!token) {
        this.logger.warn(`Client ${client.id} connection rejected: No token`);
        client.disconnect();
        return;
      }

      // Verify JWT
      const payload = this.jwtService.verify(token);
      const userId = payload.sub;

      if (payload.jti && (await this.tokenBlacklist.isBlacklisted(payload.jti))) {
        this.rejectConnection(client, 'Token has been revoked');
        return;
      }
      // Family revoked after a reuse detection (compromised refresh chain)
      if (payload.fid && (await this.tokenBlacklist.isFamilyRevoked(payload.fid))) {
        this.rejectConnection(client, 'Session has been revoked');
        return;
      }
      if (!(await this.chatService.isAccountActive(userId))) {
        this.rejectConnection(client, 'Account is not active');
        return;
      }
      // Revocation that does not depend on Redis: `tv` must be the user's current tokenVersion
      if (!(await this.authService.isSessionCurrent(userId, payload.tv))) {
        this.rejectConnection(client, 'Session has been revoked');
        return;
      }
      client.userId = userId;
      // Session (refresh-token family) id, so a logout closes exactly this session's sockets
      client.data.sid = payload.sid;
      // Visible through server.in(room).fetchSockets() (also on a multi-node adapter)
      client.data.userId = userId;
      // Default-off: counts as watching only after the client says it is in the foreground.
      // `??=` so a value already set by a handler that ran during the awaits above
      // (a join with foreground, an app_state) is never overwritten.
      client.data.foreground ??= false;

      // Join user's personal room for direct notifications (also what presence is read from)
      client.join(`user:${userId}`);

      this.logger.log(`User ${userId} connected (socket: ${client.id})`);

      // Tell the user's active, unblocked matches (and nobody else) they are online
      void this.broadcastPresence(userId, WS_EVENTS.USER_ONLINE);
    } catch (error) {
      this.logger.error(`Connection error: ${error}`);
      client.emit(WS_EVENTS.ERROR, { message: 'Authentication failed' });
      client.disconnect();
    }
  }

  /**
   * Handle client disconnection
   */
  async handleDisconnect(client: AuthenticatedSocket) {
    const userId = client.userId;
    if (userId) {
      this.logger.log(`User ${userId} disconnected (socket: ${client.id})`);
      // The closing socket has already left its rooms, so what is left in the user's room, on
      // any instance, are their other devices. None left: the user is fully offline.
      if (!(await this.isUserOnline(userId))) {
        void this.broadcastPresence(userId, WS_EVENTS.USER_OFFLINE);
      }
    }
  }

  /**
   * The client reports whether the app is in the foreground. Stored on the socket
   * and used to decide if a new message needs a push.
   */
  @SubscribeMessage(WS_EVENTS.APP_STATE)
  handleAppState(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { foreground?: unknown }
  ) {
    if (!client.userId) {
      return { error: 'Not authenticated' };
    }
    if (typeof data?.foreground !== 'boolean') {
      return { error: 'foreground must be a boolean' };
    }
    client.data.foreground = data.foreground;
    return { success: true };
  }

  /**
   * Join a conversation room
   */
  @SubscribeMessage(WS_EVENTS.JOIN_CONVERSATION)
  async handleJoinConversation(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: JoinConversationDto
  ) {
    const userId = client.userId;
    if (!userId) {
      return { error: 'Not authenticated' };
    }

    try {
      // Verify user is part of an open conversation (via service)
      await this.chatService.assertCanAccess(userId, data.conversationId);

      // Join the conversation room
      client.join(`conversation:${data.conversationId}`);
      // The join carries the app state, so it cannot be lost to an app_state sent
      // before authentication finished. Omitted: leave the stored value alone.
      if (typeof data.foreground === 'boolean') client.data.foreground = data.foreground;

      this.logger.log(`User ${userId} joined conversation ${data.conversationId}`);
      return { success: true };
    } catch (error) {
      const code = this.errorCode(error);
      client.emit(WS_EVENTS.ERROR, {
        message: 'Cannot join conversation',
        code,
        event: WS_EVENTS.JOIN_CONVERSATION,
        conversationId: data.conversationId,
      });
      return { error: 'Cannot join conversation', code };
    }
  }

  /**
   * Leave a conversation room
   */
  @SubscribeMessage(WS_EVENTS.LEAVE_CONVERSATION)
  handleLeaveConversation(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: JoinConversationDto
  ) {
    client.leave(`conversation:${data.conversationId}`);
    return { success: true };
  }

  /**
   * Send a message
   */
  @SubscribeMessage(WS_EVENTS.SEND_MESSAGE)
  async handleSendMessage(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: unknown
  ) {
    const userId = client.userId;
    if (!userId) {
      return { error: 'Not authenticated' };
    }

    const parsed = await parseSendMessage(payload);
    if ('error' in parsed) {
      const conversationId = (payload as { conversationId?: unknown } | null)?.conversationId;
      client.emit(WS_EVENTS.ERROR, {
        message: parsed.error,
        code: VALIDATION_FAILED,
        event: WS_EVENTS.SEND_MESSAGE,
        conversationId: typeof conversationId === 'string' ? conversationId : undefined,
      });
      return { error: parsed.error, code: VALIDATION_FAILED };
    }
    const data = parsed.dto;

    try {
      // Persist message via service
      const message = await this.chatService.sendMessage(userId, data);

      // Broadcast to conversation room
      this.server.to(`conversation:${data.conversationId}`).emit(WS_EVENTS.NEW_MESSAGE, message);

      // Push the recipient if they are not in the room (fire-and-forget)
      void this.pushIfRecipientAway(data.conversationId, userId);

      this.logger.log(`Message sent in conversation ${data.conversationId}`);
      return { success: true, message };
    } catch (error) {
      this.logSendFailure(error);
      const message = messageOf(error) || 'Failed to send message';
      const code = this.errorCode(error);
      client.emit(WS_EVENTS.ERROR, {
        message,
        code,
        event: WS_EVENTS.SEND_MESSAGE,
        conversationId: data.conversationId,
      });
      return { error: message, code };
    }
  }

  /**
   * Mark message as read
   */
  @SubscribeMessage(WS_EVENTS.MARK_READ)
  async handleMarkRead(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: MarkReadDto
  ) {
    const userId = client.userId;
    if (!userId) {
      return { error: 'Not authenticated' };
    }

    try {
      const receipt = await this.chatService.markAsRead(userId, data.messageId);

      // Only when the message really flipped to read. The sender's personal room
      // reaches them even if they have not joined the conversation room; one
      // emit to both rooms delivers once per socket.
      if (receipt) {
        const { senderId, ...payload } = receipt;
        this.server
          .to([`user:${senderId}`, `conversation:${receipt.conversationId}`])
          .emit(WS_EVENTS.MESSAGE_READ, payload);
      }
      return { success: true };
    } catch (error) {
      const code = this.errorCode(error);
      const message = messageOf(error) || 'Failed to mark as read';
      client.emit(WS_EVENTS.ERROR, {
        message,
        code,
        event: WS_EVENTS.MARK_READ,
        messageId: data.messageId,
      });
      return { error: message, code };
    }
  }

  /**
   * Handle typing indicator
   */
  @SubscribeMessage(WS_EVENTS.TYPING)
  async handleTyping(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: TypingIndicatorDto
  ) {
    const userId = client.userId;
    if (!userId) {
      return { error: 'Not authenticated' };
    }

    try {
      await this.chatService.assertCanAccess(userId, data.conversationId);
    } catch (error) {
      const code = this.errorCode(error);
      client.emit(WS_EVENTS.ERROR, {
        message: 'Cannot send typing indicator',
        code,
        event: WS_EVENTS.TYPING,
        conversationId: data.conversationId,
      });
      return { error: 'Cannot send typing indicator', code };
    }

    // Broadcast typing status to conversation room (except sender)
    client.to(`conversation:${data.conversationId}`).emit(WS_EVENTS.USER_TYPING, {
      userId,
      isTyping: data.isTyping,
      conversationId: data.conversationId,
    });

    return { success: true };
  }

  /**
   * Check if a user has at least one open socket, on any instance. When the lookup fails the
   * user is reported as online: a missed "offline" is harmless, a wrong one is not.
   */
  async isUserOnline(userId: string): Promise<boolean> {
    try {
      const sockets = await this.fetchRoomSockets(`user:${userId}`);
      return sockets.length > 0;
    } catch (error) {
      this.logger.warn(`Online check failed for ${userId}: ${messageOf(error)}`);
      return true;
    }
  }

  /**
   * The sockets in a room across every instance (adapter fetchSockets). It asks the other instances
   * through Redis, so while Redis is down it could wait for answers that never come: after
   * FETCH_SOCKETS_TIMEOUT_MS (or on an adapter error) the answer is this instance's own sockets,
   * which keeps presence and the push check working for same-instance recipients.
   */
  private async fetchRoomSockets(room: string) {
    let timer: NodeJS.Timeout | undefined;
    try {
      const clusterWide = this.server.in(room).fetchSockets();
      // If the timeout wins, the abandoned lookup may still reject later: never leave it unhandled
      clusterWide.catch(() => undefined);
      return await Promise.race([
        clusterWide,
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error(`timed out after ${FETCH_SOCKETS_TIMEOUT_MS} ms`)),
            FETCH_SOCKETS_TIMEOUT_MS
          );
        }),
      ]);
    } catch (error) {
      this.logger.warn(
        `Cluster-wide socket lookup for ${room} failed, using local sockets: ${messageOf(error)}`
      );
      return this.server.local.in(room).fetchSockets();
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /**
   * A conversation was closed kindly: both users (every socket, also outside the room) and the
   * conversation room get the final message and the closed state. Never throws.
   */
  emitConversationClosed(payload: ConversationClosedDto, recipientId: string) {
    try {
      this.server
        .to([
          `conversation:${payload.conversationId}`,
          `user:${recipientId}`,
          `user:${payload.closedBy}`,
        ])
        .emit(WS_EVENTS.CONVERSATION_CLOSED, payload);
    } catch (error) {
      this.logger.warn(`Conversation-closed emit failed: ${messageOf(error)}`);
    }
  }

  /**
   * The date plan of a conversation changed: both users (every socket, also outside the room) get
   * the plan and the system message. The payload never carries a check-in. Never throws.
   */
  emitDatePlanUpdated(payload: DatePlanUpdatedPayload, userIds: readonly string[]) {
    try {
      this.server
        .to([`conversation:${payload.conversationId}`, ...userIds.map((id) => `user:${id}`)])
        .emit(WS_EVENTS.DATE_PLAN_UPDATED, payload);
    } catch (error) {
      this.logger.warn(`Date-plan emit failed: ${messageOf(error)}`);
    }
  }

  /**
   * Send notification to specific user
   */
  sendToUser(userId: string, event: string, data: unknown) {
    this.server.to(`user:${userId}`).emit(event, data);
  }

  /**
   * Send a presence event to the user's ACTIVE, unblocked matches only.
   * Presence is best-effort: a failure here never affects the connection.
   */
  private async broadcastPresence(
    userId: string,
    event: typeof WS_EVENTS.USER_ONLINE | typeof WS_EVENTS.USER_OFFLINE
  ) {
    try {
      const peerIds = await this.chatService.getPresencePeerIds(userId);
      // An empty room list would broadcast to everyone, so bail out first
      if (peerIds.length === 0) return;
      this.server.to(peerIds.map((id) => `user:${id}`)).emit(event, { userId });
    } catch (error) {
      this.logger.warn(`Presence broadcast failed for ${userId}: ${messageOf(error)}`);
    }
  }

  /**
   * Push notification for a new message, unless the recipient is watching it live:
   * one of their sockets is in the conversation room AND has reported
   * `app_state { foreground: true }` (default is false on every new connection).
   * Room membership alone is not trusted: a backgrounded app can re-join the room
   * through a reconnect. Never throws: a failure here must not affect the message
   * that was just sent.
   */
  private async pushIfRecipientAway(conversationId: string, senderId: string) {
    try {
      const presentUserIds = await this.presentUserIdsFor(conversationId, senderId);
      if (!presentUserIds) return;
      await this.notifications.notifyNewMessage({ conversationId, senderId, presentUserIds });
    } catch (error) {
      this.logger.warn(`Message push skipped for ${conversationId}: ${messageOf(error)}`);
    }
  }

  /**
   * Push the other participant after a date-plan change (T-074), under the same presence rule as
   * messages. Fire-and-forget: never throws, so it cannot change the HTTP answer.
   */
  async pushDatePlanChange(event: {
    conversationId: string;
    planId: string;
    kind: DatePlanPushKind;
    actorId: string;
  }): Promise<void> {
    try {
      const presentUserIds = await this.presentUserIdsFor(event.conversationId, event.actorId);
      if (!presentUserIds) return;
      await this.notifications.notifyDatePlan({ ...event, presentUserIds });
    } catch (error) {
      this.logger.warn(`Date-plan push skipped for ${event.conversationId}: ${messageOf(error)}`);
    }
  }

  /**
   * Push the other participant after a kind close (T-200), under the same presence rule as
   * messages. Fire-and-forget: never throws, so it cannot change the HTTP answer.
   */
  async pushConversationClosed(event: { conversationId: string; closedBy: string }): Promise<void> {
    try {
      const presentUserIds = await this.presentUserIdsFor(event.conversationId, event.closedBy);
      if (!presentUserIds) return;
      await this.notifications.notifyConversationClosed({ ...event, presentUserIds });
    } catch (error) {
      this.logger.warn(
        `Conversation-closed push skipped for ${event.conversationId}: ${messageOf(error)}`
      );
    }
  }

  /**
   * Users watching the conversation right now (a socket in its room that reported foreground), or
   * null when the acting user is no longer ACTIVE (suspended/banned mid-session): that triggers
   * nothing.
   */
  private async presentUserIdsFor(conversationId: string, actorId: string) {
    if (!(await this.chatService.isAccountActive(actorId))) return null;
    const sockets = await this.fetchRoomSockets(`conversation:${conversationId}`);
    return sockets
      .filter((socket) => socket.data?.foreground === true)
      .map((socket) => socket.data?.userId)
      .filter((id): id is string => typeof id === 'string');
  }

  /** Tell the user why and close all of their sockets (suspended / banned). */
  private disconnectUser(userId: string) {
    const room = `user:${userId}`;
    this.server.local.to(room).emit(WS_EVENTS.ERROR, {
      message: 'Account is not active',
      code: ACCOUNT_RESTRICTED,
    });
    this.server.local.in(room).disconnectSockets(true);
    this.logger.warn(`Disconnected sockets of restricted user ${userId}`);
  }

  /**
   * A session ended (logout, log out everywhere, password reset): tell the client and close
   * the sockets. With a sessionId only that session's sockets close; without it all of the
   * user's sockets do.
   */
  private async disconnectSession(userId: string, sessionId?: string) {
    const room = `user:${userId}`;
    try {
      if (!sessionId) {
        this.server.local.to(room).emit(WS_EVENTS.ERROR, {
          message: 'Session has ended',
          code: SESSION_REVOKED,
        });
        this.server.local.in(room).disconnectSockets(true);
        this.logger.log(`Closed all sockets of user ${userId} (sessions revoked)`);
        return;
      }
      const sockets = await this.server.local.in(room).fetchSockets();
      for (const socket of sockets) {
        if (socket.data?.sid === sessionId) {
          socket.emit(WS_EVENTS.ERROR, { message: 'Session has ended', code: SESSION_REVOKED });
          socket.disconnect(true);
        }
      }
    } catch (error) {
      this.logger.warn(`Could not close sockets of user ${userId}: ${messageOf(error)}`);
    }
  }

  private rejectConnection(client: Socket, message: string) {
    this.logger.warn(`Client ${client.id} connection rejected: ${message}`);
    client.emit(WS_EVENTS.ERROR, { message });
    client.disconnect();
  }

  /**
   * Expected refusals (blocked, not a participant, match closed, invalid payload: an HttpException
   * below 500) are normal traffic: WARN, so error dashboards only show unexpected failures.
   */
  private logSendFailure(error: unknown) {
    const failure = error as { getStatus?: () => number; message?: string } | null;
    const status = typeof failure?.getStatus === 'function' ? failure.getStatus() : undefined;
    const expected = status !== undefined && status < 500;
    const message = `Send message ${expected ? 'refused' : 'error'}: ${failure?.message}`;
    if (expected) {
      this.logger.warn(message);
    } else {
      this.logger.error(message);
    }
  }

  /** Stable machine-readable code for the mobile client. */
  private errorCode(error: unknown): string {
    const response = (error as { getResponse?: () => unknown } | null)?.getResponse?.();
    const code =
      typeof response === 'object' ? (response as { code?: string } | null)?.code : undefined;
    return code || CONVERSATION_UNAVAILABLE;
  }

  /** Remove both users' sockets from the conversation room after a block. */
  private async evictFromConversation(userA: string, userB: string) {
    try {
      const conversationId = await this.chatService.getConversationIdBetween(userA, userB);
      if (!conversationId) return;
      const room = `conversation:${conversationId}`;
      for (const id of [userA, userB]) {
        this.server.local.in(`user:${id}`).socketsLeave(room);
        this.server.local.to(`user:${id}`).emit(WS_EVENTS.ERROR, {
          message: 'This conversation is no longer available',
          code: CONVERSATION_UNAVAILABLE,
          conversationId,
        });
      }
    } catch (error) {
      this.logger.error(`Failed to evict from conversation: ${messageOf(error)}`);
    }
  }

  /**
   * Extract JWT token from socket handshake
   */
  private extractToken(client: Socket): string | null {
    // Check Authorization header
    const authHeader = client.handshake.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      return authHeader.substring(7);
    }

    // Check query parameter
    const token = client.handshake.query.token;
    if (typeof token === 'string') {
      return token;
    }

    return null;
  }
}
