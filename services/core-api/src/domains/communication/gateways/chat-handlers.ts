/**
 * Bodies of the chat gateway's client-event handlers (join, send, read receipt, typing). A plain
 * class owned by the gateway (not a Nest provider): the gateway keeps the @SubscribeMessage
 * methods and delegates here, so routing and acks are unchanged.
 *
 * @module Communication/Chat
 */

import type { Server } from 'socket.io';
import type { Logger } from '@nestjs/common';
import type { ChatService } from '../services/chat.service';
import type { MarkReadDto, TypingIndicatorDto, JoinConversationDto } from '../dto';
import type { ChatPresence } from './chat-presence';
import {
  AuthenticatedSocket,
  VALIDATION_FAILED,
  WS_EVENTS,
  errorCode,
  logSendFailure,
  messageOf,
  parseSendMessage,
} from './chat.gateway.support';

const notAuthenticated = () => ({ error: 'Not authenticated' });

export class ChatHandlers {
  constructor(
    private readonly getServer: () => Server,
    private readonly logger: Logger,
    private readonly chatService: ChatService,
    private readonly presence: ChatPresence
  ) {}

  async join(client: AuthenticatedSocket, data: JoinConversationDto) {
    const userId = client.userId;
    if (!userId) {
      return notAuthenticated();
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
      const code = errorCode(error);
      client.emit(WS_EVENTS.ERROR, {
        message: 'Cannot join conversation',
        code,
        event: WS_EVENTS.JOIN_CONVERSATION,
        conversationId: data.conversationId,
      });
      return { error: 'Cannot join conversation', code };
    }
  }

  async send(client: AuthenticatedSocket, payload: unknown) {
    const userId = client.userId;
    if (!userId) {
      return notAuthenticated();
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
      this.getServer()
        .to(`conversation:${data.conversationId}`)
        .emit(WS_EVENTS.NEW_MESSAGE, message);

      // Push the recipient if they are not in the room (fire-and-forget)
      void this.presence.pushIfRecipientAway(data.conversationId, userId);

      this.logger.log(`Message sent in conversation ${data.conversationId}`);
      return { success: true, message };
    } catch (error) {
      logSendFailure(this.logger, error);
      const message = messageOf(error) || 'Failed to send message';
      const code = errorCode(error);
      client.emit(WS_EVENTS.ERROR, {
        message,
        code,
        event: WS_EVENTS.SEND_MESSAGE,
        conversationId: data.conversationId,
      });
      return { error: message, code };
    }
  }

  async markRead(client: AuthenticatedSocket, data: MarkReadDto) {
    const userId = client.userId;
    if (!userId) {
      return notAuthenticated();
    }

    try {
      const receipt = await this.chatService.markAsRead(userId, data.messageId);

      // Only when the message really flipped to read. The sender's personal room
      // reaches them even if they have not joined the conversation room; one
      // emit to both rooms delivers once per socket.
      if (receipt) {
        const { senderId, ...payload } = receipt;
        this.getServer()
          .to([`user:${senderId}`, `conversation:${receipt.conversationId}`])
          .emit(WS_EVENTS.MESSAGE_READ, payload);
      }
      return { success: true };
    } catch (error) {
      const code = errorCode(error);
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

  async typing(client: AuthenticatedSocket, data: TypingIndicatorDto) {
    const userId = client.userId;
    if (!userId) {
      return notAuthenticated();
    }

    try {
      await this.chatService.assertCanAccess(userId, data.conversationId);
    } catch (error) {
      const code = errorCode(error);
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
}
