/**
 * Presence, room lookups and push-when-away logic of the chat gateway. A plain class owned by
 * the gateway (not a Nest provider); it shares the gateway's logger and reads the Socket.IO
 * server lazily because the server is injected into the gateway after construction.
 *
 * @module Communication/Chat
 */

import type { Server } from 'socket.io';
import type { Logger } from '@nestjs/common';
import type { ChatService } from '../services/chat.service';
import type { NotificationsService } from '../../notifications/services/notifications.service';
import type { DatePlanPushKind } from '../../notifications/notification-content';
import { FETCH_SOCKETS_TIMEOUT_MS, WS_EVENTS, messageOf } from './chat.gateway.support';

export class ChatPresence {
  constructor(
    private readonly getServer: () => Server,
    private readonly logger: Logger,
    private readonly chatService: ChatService,
    private readonly notifications: NotificationsService
  ) {}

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
  async fetchRoomSockets(room: string) {
    const server = this.getServer();
    let timer: NodeJS.Timeout | undefined;
    try {
      const clusterWide = server.in(room).fetchSockets();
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
      return server.local.in(room).fetchSockets();
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /**
   * Send a presence event to the user's ACTIVE, unblocked matches only.
   * Presence is best-effort: a failure here never affects the connection.
   */
  async broadcastPresence(
    userId: string,
    event: typeof WS_EVENTS.USER_ONLINE | typeof WS_EVENTS.USER_OFFLINE
  ) {
    try {
      const peerIds = await this.chatService.getPresencePeerIds(userId);
      // An empty room list would broadcast to everyone, so bail out first
      if (peerIds.length === 0) return;
      this.getServer()
        .to(peerIds.map((id) => `user:${id}`))
        .emit(event, { userId });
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
  async pushIfRecipientAway(conversationId: string, senderId: string) {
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
}
