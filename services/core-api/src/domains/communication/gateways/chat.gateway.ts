/**
 * Chat WebSocket Gateway (Socket.IO): message sending, typing indicators, read receipts.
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
import { SentryWsExceptionFilter } from '../../../common/monitoring/ws-exception-filter';
import { JwtService } from '@nestjs/jwt';
import { ChatService } from '../services/chat.service';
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
  MarkReadDto,
  TypingIndicatorDto,
  JoinConversationDto,
  ConversationClosedDto,
  DatePlanUpdatedPayload,
} from '../dto';
import { AuthenticatedSocket, WS_EVENTS, extractToken } from './chat.gateway.support';
import { ChatConnectionAuth } from './chat-connection-auth';
import { ChatHandlers } from './chat-handlers';
import { ChatPresence } from './chat-presence';
import { ChatSocketControl } from './chat-socket-control';

// Re-exported so existing importers of the gateway module keep compiling.
export {
  ACCOUNT_RESTRICTED,
  FETCH_SOCKETS_TIMEOUT_MS,
  SESSION_REVOKED,
  VALIDATION_FAILED,
  WS_EVENTS,
  parseSendMessage,
} from './chat.gateway.support';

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
  private readonly connectionAuth: ChatConnectionAuth;
  private readonly presence: ChatPresence;
  private readonly socketControl: ChatSocketControl;
  private readonly handlers: ChatHandlers;

  // No per-process socket registry: "is the user online" is answered from the room `user:<id>`
  // through the adapter (fetchSockets covers every instance).

  constructor(
    private readonly chatService: ChatService,
    jwtService: JwtService,
    tokenBlacklist: TokenBlacklistService,
    private readonly safetyEvents: SafetyEventsService,
    notifications: NotificationsService,
    authService: AuthService,
    private readonly sessionEvents: SessionEventsService,
    private readonly appVersion: AppVersionPolicy
  ) {
    const getServer = () => this.server;
    this.connectionAuth = new ChatConnectionAuth(
      jwtService,
      tokenBlacklist,
      chatService,
      authService
    );
    this.presence = new ChatPresence(getServer, this.logger, chatService, notifications);
    this.socketControl = new ChatSocketControl(getServer, this.logger, chatService);
    this.handlers = new ChatHandlers(getServer, this.logger, chatService, this.presence);
  }

  afterInit(server?: Pick<Server, 'use'>) {
    // Forced update: an app build below the minimum is refused during the handshake, so the
    // client gets `connect_error` with `err.data.code` APP_UPDATE_REQUIRED (no session is created)
    server?.use((socket, next) => this.checkAppVersion(socket, next));
    // The three listeners below run on EVERY instance (the events travel through Redis in a
    // cluster), so each acts on its own sockets only (`server.local`); using the cluster-wide
    // operators here would make every instance repeat the action on every socket.
    // When a block happens, evict both users from that conversation's room
    this.safetyEvents.onUserBlocked(({ blockerUserId, blockedUserId }) => {
      void this.socketControl.evictFromConversation(blockerUserId, blockedUserId);
    });
    // When an admin suspends/bans a user, close every socket they have open
    this.safetyEvents.onUserRestricted(({ userId }) => {
      this.socketControl.disconnectUser(userId);
    });
    // Logout / logout-everywhere / password reset: close the sockets of the ended session(s)
    this.sessionEvents.onSessionRevoked(({ userId, sessionId }) => {
      void this.socketControl.disconnectSession(userId, sessionId);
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

  /** Handle client connection. */
  async handleConnection(client: AuthenticatedSocket) {
    try {
      const token = extractToken(client);
      if (!token) {
        this.logger.warn(`Client ${client.id} connection rejected: No token`);
        client.disconnect();
        return;
      }

      const verdict = await this.connectionAuth.verify(token);
      if ('rejected' in verdict) {
        this.rejectConnection(client, verdict.rejected);
        return;
      }
      const { userId } = verdict;
      client.userId = userId;
      // Session (refresh-token family) id, so a logout closes exactly this session's sockets
      client.data.sid = verdict.sid;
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
      void this.presence.broadcastPresence(userId, WS_EVENTS.USER_ONLINE);
    } catch (error) {
      this.logger.error(`Connection error: ${error}`);
      client.emit(WS_EVENTS.ERROR, { message: 'Authentication failed' });
      client.disconnect();
    }
  }

  /** Handle client disconnection. */
  async handleDisconnect(client: AuthenticatedSocket) {
    const userId = client.userId;
    if (userId) {
      this.logger.log(`User ${userId} disconnected (socket: ${client.id})`);
      // The closing socket has already left its rooms, so what is left in the user's room, on
      // any instance, are their other devices. None left: the user is fully offline.
      if (!(await this.isUserOnline(userId))) {
        void this.presence.broadcastPresence(userId, WS_EVENTS.USER_OFFLINE);
      }
    }
  }

  /** The client reports whether the app is in the foreground (used to decide on a push). */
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

  /** Join a conversation room. */
  @SubscribeMessage(WS_EVENTS.JOIN_CONVERSATION)
  handleJoinConversation(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: JoinConversationDto
  ) {
    return this.handlers.join(client, data);
  }

  /** Leave a conversation room. */
  @SubscribeMessage(WS_EVENTS.LEAVE_CONVERSATION)
  handleLeaveConversation(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: JoinConversationDto
  ) {
    client.leave(`conversation:${data.conversationId}`);
    return { success: true };
  }

  /** Send a message. */
  @SubscribeMessage(WS_EVENTS.SEND_MESSAGE)
  handleSendMessage(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: unknown
  ) {
    return this.handlers.send(client, payload);
  }

  /** Mark message as read. */
  @SubscribeMessage(WS_EVENTS.MARK_READ)
  handleMarkRead(@ConnectedSocket() client: AuthenticatedSocket, @MessageBody() data: MarkReadDto) {
    return this.handlers.markRead(client, data);
  }

  /** Handle typing indicator. */
  @SubscribeMessage(WS_EVENTS.TYPING)
  handleTyping(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: TypingIndicatorDto
  ) {
    return this.handlers.typing(client, data);
  }

  /** Check if a user has at least one open socket, on any instance (see ChatPresence). */
  isUserOnline(userId: string): Promise<boolean> {
    return this.presence.isUserOnline(userId);
  }

  /** Push the other participant after a date-plan change (T-074). Never throws. */
  pushDatePlanChange(event: {
    conversationId: string;
    planId: string;
    kind: DatePlanPushKind;
    actorId: string;
  }): Promise<void> {
    return this.presence.pushDatePlanChange(event);
  }

  /** Push the other participant after a kind close (T-200). Never throws. */
  pushConversationClosed(event: { conversationId: string; closedBy: string }): Promise<void> {
    return this.presence.pushConversationClosed(event);
  }

  /** A conversation was closed kindly: tells both users and the room. Never throws. */
  emitConversationClosed(payload: ConversationClosedDto, recipientId: string) {
    this.socketControl.emitConversationClosed(payload, recipientId);
  }

  /** The date plan of a conversation changed: tells both users and the room. Never throws. */
  emitDatePlanUpdated(payload: DatePlanUpdatedPayload, userIds: readonly string[]) {
    this.socketControl.emitDatePlanUpdated(payload, userIds);
  }

  /** Send notification to specific user. */
  sendToUser(userId: string, event: string, data: unknown) {
    this.server.to(`user:${userId}`).emit(event, data);
  }

  private rejectConnection(client: Socket, message: string) {
    this.logger.warn(`Client ${client.id} connection rejected: ${message}`);
    client.emit(WS_EVENTS.ERROR, { message });
    client.disconnect();
  }
}
