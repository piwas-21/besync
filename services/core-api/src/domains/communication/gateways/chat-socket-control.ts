/**
 * Server-initiated socket control of the chat gateway: closing the sockets of a restricted user or
 * an ended session, and evicting users from a conversation room after a block. A plain class owned
 * by the gateway (not a Nest provider); every operation acts on this instance's sockets only
 * (`server.local`), because the triggering events reach every instance.
 *
 * @module Communication/Chat
 */

import type { Server } from 'socket.io';
import type { Logger } from '@nestjs/common';
import { CONVERSATION_UNAVAILABLE, type ChatService } from '../services/chat.service';
import type { ConversationClosedDto, DatePlanUpdatedPayload } from '../dto';
import { ACCOUNT_RESTRICTED, SESSION_REVOKED, WS_EVENTS, messageOf } from './chat.gateway.support';

export class ChatSocketControl {
  constructor(
    private readonly getServer: () => Server,
    private readonly logger: Logger,
    private readonly chatService: ChatService
  ) {}

  /** Tell the user why and close all of their sockets (suspended / banned). */
  disconnectUser(userId: string) {
    const room = `user:${userId}`;
    const server = this.getServer();
    server.local.to(room).emit(WS_EVENTS.ERROR, {
      message: 'Account is not active',
      code: ACCOUNT_RESTRICTED,
    });
    server.local.in(room).disconnectSockets(true);
    this.logger.warn(`Disconnected sockets of restricted user ${userId}`);
  }

  /**
   * A session ended (logout, log out everywhere, password reset): tell the client and close
   * the sockets. With a sessionId only that session's sockets close; without it all of the
   * user's sockets do.
   */
  async disconnectSession(userId: string, sessionId?: string) {
    const room = `user:${userId}`;
    try {
      const server = this.getServer();
      if (!sessionId) {
        server.local.to(room).emit(WS_EVENTS.ERROR, {
          message: 'Session has ended',
          code: SESSION_REVOKED,
        });
        server.local.in(room).disconnectSockets(true);
        this.logger.log(`Closed all sockets of user ${userId} (sessions revoked)`);
        return;
      }
      const sockets = await server.local.in(room).fetchSockets();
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

  /**
   * A conversation was closed kindly: both users (every socket, also outside the room) and the
   * conversation room get the final message and the closed state. Never throws.
   */
  emitConversationClosed(payload: ConversationClosedDto, recipientId: string) {
    try {
      this.getServer()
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
      this.getServer()
        .to([`conversation:${payload.conversationId}`, ...userIds.map((id) => `user:${id}`)])
        .emit(WS_EVENTS.DATE_PLAN_UPDATED, payload);
    } catch (error) {
      this.logger.warn(`Date-plan emit failed: ${messageOf(error)}`);
    }
  }

  /** Remove both users' sockets from the conversation room after a block. */
  async evictFromConversation(userA: string, userB: string) {
    try {
      const conversationId = await this.chatService.getConversationIdBetween(userA, userB);
      if (!conversationId) return;
      const room = `conversation:${conversationId}`;
      const server = this.getServer();
      for (const id of [userA, userB]) {
        server.local.in(`user:${id}`).socketsLeave(room);
        server.local.to(`user:${id}`).emit(WS_EVENTS.ERROR, {
          message: 'This conversation is no longer available',
          code: CONVERSATION_UNAVAILABLE,
          conversationId,
        });
      }
    } catch (error) {
      this.logger.error(`Failed to evict from conversation: ${messageOf(error)}`);
    }
  }
}
