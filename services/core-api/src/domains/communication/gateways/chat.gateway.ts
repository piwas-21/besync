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
import { Logger, UseGuards } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ChatService } from '../services/chat.service';
import {
  SendMessageDto,
  MarkReadDto,
  TypingIndicatorDto,
  JoinConversationDto,
} from '../dto';

// WebSocket events
export const WS_EVENTS = {
  // Client -> Server
  JOIN_CONVERSATION: 'join_conversation',
  LEAVE_CONVERSATION: 'leave_conversation',
  SEND_MESSAGE: 'send_message',
  MARK_READ: 'mark_read',
  TYPING: 'typing',

  // Server -> Client
  NEW_MESSAGE: 'new_message',
  MESSAGE_READ: 'message_read',
  USER_TYPING: 'user_typing',
  USER_ONLINE: 'user_online',
  USER_OFFLINE: 'user_offline',
  ERROR: 'error',
} as const;

interface AuthenticatedSocket extends Socket {
  userId?: string;
}

@WebSocketGateway({
  namespace: '/chat',
  cors: {
    origin: [
      'http://localhost:3000',
      'http://localhost:5173',
      'https://besync.app',
    ],
    credentials: true,
  },
})
export class ChatGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(ChatGateway.name);
  private readonly connectedUsers = new Map<string, Set<string>>(); // userId -> socketIds

  constructor(
    private readonly chatService: ChatService,
    private readonly jwtService: JwtService,
  ) {}

  afterInit() {
    this.logger.log('Chat WebSocket Gateway initialized');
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
      client.userId = userId;

      // Track connected user
      if (!this.connectedUsers.has(userId)) {
        this.connectedUsers.set(userId, new Set());
      }
      this.connectedUsers.get(userId)!.add(client.id);

      // Join user's personal room for direct notifications
      client.join(`user:${userId}`);

      this.logger.log(`User ${userId} connected (socket: ${client.id})`);

      // Notify others that user is online
      client.broadcast.emit(WS_EVENTS.USER_ONLINE, { userId });
    } catch (error) {
      this.logger.error(`Connection error: ${error}`);
      client.emit(WS_EVENTS.ERROR, { message: 'Authentication failed' });
      client.disconnect();
    }
  }

  /**
   * Handle client disconnection
   */
  handleDisconnect(client: AuthenticatedSocket) {
    const userId = client.userId;
    if (userId) {
      const userSockets = this.connectedUsers.get(userId);
      if (userSockets) {
        userSockets.delete(client.id);
        if (userSockets.size === 0) {
          this.connectedUsers.delete(userId);
          // User fully offline
          client.broadcast.emit(WS_EVENTS.USER_OFFLINE, { userId });
        }
      }
      this.logger.log(`User ${userId} disconnected (socket: ${client.id})`);
    }
  }

  /**
   * Join a conversation room
   */
  @SubscribeMessage(WS_EVENTS.JOIN_CONVERSATION)
  async handleJoinConversation(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: JoinConversationDto,
  ) {
    const userId = client.userId;
    if (!userId) {
      return { error: 'Not authenticated' };
    }

    try {
      // Verify user is part of conversation (via service)
      await this.chatService.getMessages(userId, data.conversationId, 1);
      
      // Join the conversation room
      client.join(`conversation:${data.conversationId}`);
      
      this.logger.log(`User ${userId} joined conversation ${data.conversationId}`);
      return { success: true };
    } catch (error) {
      client.emit(WS_EVENTS.ERROR, {
        message: 'Cannot join conversation',
        event: WS_EVENTS.JOIN_CONVERSATION,
        conversationId: data.conversationId,
      });
      return { error: 'Cannot join conversation' };
    }
  }

  /**
   * Leave a conversation room
   */
  @SubscribeMessage(WS_EVENTS.LEAVE_CONVERSATION)
  handleLeaveConversation(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: JoinConversationDto,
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
    @MessageBody() data: SendMessageDto,
  ) {
    const userId = client.userId;
    if (!userId) {
      return { error: 'Not authenticated' };
    }

    try {
      // Persist message via service
      const message = await this.chatService.sendMessage(userId, data);

      // Broadcast to conversation room
      this.server
        .to(`conversation:${data.conversationId}`)
        .emit(WS_EVENTS.NEW_MESSAGE, message);

      this.logger.log(`Message sent in conversation ${data.conversationId}`);
      return { success: true, message };
    } catch (error: any) {
      this.logger.error(`Send message error: ${error.message}`);
      const message = error.message || 'Failed to send message';
      client.emit(WS_EVENTS.ERROR, {
        message,
        event: WS_EVENTS.SEND_MESSAGE,
        conversationId: data.conversationId,
      });
      return { error: message };
    }
  }

  /**
   * Mark message as read
   */
  @SubscribeMessage(WS_EVENTS.MARK_READ)
  async handleMarkRead(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: MarkReadDto,
  ) {
    const userId = client.userId;
    if (!userId) {
      return { error: 'Not authenticated' };
    }

    try {
      await this.chatService.markAsRead(userId, data.messageId);

      // Could broadcast read receipt to sender
      return { success: true };
    } catch (error: any) {
      return { error: error.message || 'Failed to mark as read' };
    }
  }

  /**
   * Handle typing indicator
   */
  @SubscribeMessage(WS_EVENTS.TYPING)
  handleTyping(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: TypingIndicatorDto,
  ) {
    const userId = client.userId;
    if (!userId) {
      return { error: 'Not authenticated' };
    }

    // Broadcast typing status to conversation room (except sender)
    client
      .to(`conversation:${data.conversationId}`)
      .emit(WS_EVENTS.USER_TYPING, {
        userId,
        isTyping: data.isTyping,
        conversationId: data.conversationId,
      });

    return { success: true };
  }

  /**
   * Check if a user is online
   */
  isUserOnline(userId: string): boolean {
    return this.connectedUsers.has(userId);
  }

  /**
   * Send notification to specific user
   */
  sendToUser(userId: string, event: string, data: any) {
    this.server.to(`user:${userId}`).emit(event, data);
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
