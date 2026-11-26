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
  Param,
  ParseUUIDPipe,
  Query,
  UseGuards,
  Request,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiResponse,
  ApiParam,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../identity/guards/jwt-auth.guard';
import { ChatService } from '../services/chat.service';
import { GetMessagesQueryDto } from '../dto';
import { ListLimitQueryDto } from '../../../common/pagination/list-limit-query.dto';

@ApiTags('Chat')
@Controller('chat')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Get('conversations')
  @ApiOperation({ summary: 'Get user conversations' })
  @ApiResponse({
    status: 200,
    description: 'Conversations; participants are { id, name, photoUrl } objects',
  })
  async getConversations(@Request() req: any, @Query() query: ListLimitQueryDto) {
    return this.chatService.getUserConversations(req.user.sub, query.limit);
  }

  @Get('conversations/:conversationId/messages')
  @ApiOperation({
    summary: 'Get messages in a conversation (newest first, keyset pagination)',
  })
  @ApiParam({ name: 'conversationId', description: 'Conversation UUID' })
  @ApiResponse({ status: 200, description: 'List of messages' })
  async getMessages(
    @Request() req: any,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Query() query: GetMessagesQueryDto,
  ) {
    return this.chatService.getMessages(
      req.user.sub,
      conversationId,
      query.limit ?? 50,
      query.before,
      query.beforeCreatedAt,
    );
  }

  @Post('conversations/:matchId')
  @ApiOperation({ summary: 'Create conversation for a match (participants only)' })
  @ApiParam({ name: 'matchId', description: 'Match UUID' })
  @ApiResponse({ status: 201, description: 'Conversation created' })
  @ApiResponse({ status: 403, description: 'Not a participant, or match not active' })
  async createConversation(
    @Request() req: any,
    @Param('matchId', ParseUUIDPipe) matchId: string,
  ) {
    const conversationId = await this.chatService.createConversation(req.user.sub, matchId);
    return { conversationId };
  }
}
