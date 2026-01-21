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
  ApiQuery,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../identity/guards/jwt-auth.guard';
import { ChatService } from '../services/chat.service';

@ApiTags('Chat')
@Controller('chat')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Get('conversations')
  @ApiOperation({ summary: 'Get user conversations' })
  @ApiResponse({ status: 200, description: 'List of conversations' })
  async getConversations(@Request() req: any) {
    return this.chatService.getUserConversations(req.user.sub);
  }

  @Get('conversations/:conversationId/messages')
  @ApiOperation({ summary: 'Get messages in a conversation' })
  @ApiParam({ name: 'conversationId', description: 'Conversation UUID' })
  @ApiQuery({ name: 'limit', required: false, description: 'Max messages (default 50)' })
  @ApiQuery({ name: 'before', required: false, description: 'Cursor for pagination' })
  @ApiResponse({ status: 200, description: 'List of messages' })
  async getMessages(
    @Request() req: any,
    @Param('conversationId') conversationId: string,
    @Query('limit') limit?: number,
    @Query('before') before?: string,
  ) {
    return this.chatService.getMessages(
      req.user.sub,
      conversationId,
      limit ?? 50,
      before,
    );
  }

  @Post('conversations/:matchId')
  @ApiOperation({ summary: 'Create conversation for a match' })
  @ApiParam({ name: 'matchId', description: 'Match UUID' })
  @ApiResponse({ status: 201, description: 'Conversation created' })
  async createConversation(@Param('matchId') matchId: string) {
    const conversationId = await this.chatService.createConversation(matchId);
    return { conversationId };
  }
}
