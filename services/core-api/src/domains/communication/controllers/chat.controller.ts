/**
 * Chat Controller
 *
 * REST endpoints for conversation and message management
 * Real-time messaging is handled via WebSocket gateway
 *
 * @module Communication/Chat
 */

import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
  Query,
  UseGuards,
  Request,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiParam } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../identity/guards/jwt-auth.guard';
import type { AuthenticatedRequest } from '../../identity/types/authenticated-request';
import { ChatService } from '../services/chat.service';
import { YourTurnService } from '../services/your-turn.service';
import { ChatGateway } from '../gateways/chat.gateway';
import { CloseConversationDto, GetMessagesQueryDto } from '../dto';
import { ListLimitQueryDto } from '../../../common/pagination/list-limit-query.dto';

@ApiTags('Chat')
@Controller('chat')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class ChatController {
  constructor(
    private readonly chatService: ChatService,
    private readonly yourTurn: YourTurnService,
    private readonly gateway: ChatGateway
  ) {}

  @Get('conversations')
  @ApiOperation({ summary: 'Get user conversations' })
  @ApiResponse({
    status: 200,
    description: 'Conversations; participants are { id, name, photoUrl } objects',
  })
  async getConversations(@Request() req: AuthenticatedRequest, @Query() query: ListLimitQueryDto) {
    return this.chatService.getUserConversations(req.user.sub, query.limit);
  }

  @Get('your-turn')
  @ApiOperation({
    summary:
      'How many conversations wait for the user, and the cap (likes and Sync Signals stop at it)',
  })
  @ApiResponse({ status: 200, description: '{ yourTurnCount, yourTurnCap }' })
  async getYourTurn(@Request() req: AuthenticatedRequest) {
    return this.yourTurn.getStatus(req.user.sub);
  }

  @Get('conversations/:conversationId/messages')
  @ApiOperation({
    summary: 'Get messages in a conversation (newest first, keyset pagination)',
  })
  @ApiParam({ name: 'conversationId', description: 'Conversation UUID' })
  @ApiResponse({ status: 200, description: 'List of messages' })
  async getMessages(
    @Request() req: AuthenticatedRequest,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Query() query: GetMessagesQueryDto
  ) {
    return this.chatService.getMessages(
      req.user.sub,
      conversationId,
      query.limit ?? 50,
      query.before,
      query.beforeCreatedAt
    );
  }

  @Post('conversations/:conversationId/close')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Close a conversation kindly: one final fixed message, then closed for both (no block)',
  })
  @ApiParam({ name: 'conversationId', description: 'Conversation UUID' })
  @ApiResponse({ status: 200, description: '{ conversationId, closedBy, message }' })
  @ApiResponse({ status: 404, description: 'Unknown, foreign or already closed conversation' })
  async closeConversation(
    @Request() req: AuthenticatedRequest,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Body() dto: CloseConversationDto
  ) {
    const { recipientId, ...closed } = await this.chatService.closeConversation(
      req.user.sub,
      conversationId,
      dto.messageKey
    );
    this.gateway.emitConversationClosed(closed, recipientId);
    return closed;
  }

  @Post('conversations/:matchId')
  @ApiOperation({ summary: 'Create conversation for a match (participants only)' })
  @ApiParam({ name: 'matchId', description: 'Match UUID' })
  @ApiResponse({ status: 201, description: 'Conversation created' })
  @ApiResponse({ status: 403, description: 'Not a participant, or match not active' })
  async createConversation(
    @Request() req: AuthenticatedRequest,
    @Param('matchId', ParseUUIDPipe) matchId: string
  ) {
    const conversationId = await this.chatService.createConversation(req.user.sub, matchId);
    return { conversationId };
  }
}
