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
  Patch,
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
import { SkipThrottle } from '@nestjs/throttler';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiParam } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../identity/guards/jwt-auth.guard';
import type { AuthenticatedRequest } from '../../identity/types/authenticated-request';
import { ChatService } from '../services/chat.service';
import { ReadReceiptsService } from '../services/read-receipts.service';
import { UserRateLimit, UserRateLimitOptions } from '../../safety/guards/user-throttler.guard';
import { YourTurnService } from '../services/your-turn.service';
import { ChatGateway } from '../gateways/chat.gateway';
import {
  ChatSettingsDto,
  CloseConversationDto,
  GetMessagesQueryDto,
  UpdateChatSettingsDto,
  VoiceUploadDto,
} from '../dto';
import { ListLimitQueryDto } from '../../../common/pagination/list-limit-query.dto';

/** Voice upload URLs per user: 30 per 10 minutes (400/404 refused requests do not count). */
export const VOICE_UPLOAD_RATE_LIMIT: UserRateLimitOptions = {
  name: 'chat-voice-upload',
  limit: 30,
  ttl: 10 * 60 * 1000,
};

@ApiTags('Chat')
@Controller('chat')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class ChatController {
  constructor(
    private readonly chatService: ChatService,
    private readonly yourTurn: YourTurnService,
    private readonly gateway: ChatGateway,
    private readonly receipts: ReadReceiptsService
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

  @Get('settings')
  @ApiOperation({ summary: 'Chat settings of the user' })
  @ApiResponse({ status: 200, description: '{ readReceipts }' })
  async getSettings(@Request() req: AuthenticatedRequest): Promise<ChatSettingsDto> {
    return this.receipts.getSettings(req.user.sub);
  }

  @Patch('settings')
  @ApiOperation({
    summary: 'Change chat settings: readReceipts off means you neither send nor see receipts',
  })
  @ApiResponse({ status: 200, description: '{ readReceipts }' })
  async updateSettings(
    @Request() req: AuthenticatedRequest,
    @Body() dto: UpdateChatSettingsDto
  ): Promise<ChatSettingsDto> {
    return this.receipts.updateSettings(req.user.sub, dto.readReceipts);
  }

  @Post('conversations/:conversationId/voice-upload')
  @HttpCode(HttpStatus.OK)
  @SkipThrottle({ default: true, short: true, medium: true, long: true })
  @UserRateLimit(VOICE_UPLOAD_RATE_LIMIT)
  @ApiOperation({
    summary:
      'Presigned PUT (audio/mp4, 5 min) for a voice message; then send it with voiceKey and voiceDurationSec',
  })
  @ApiParam({ name: 'conversationId', description: 'Conversation UUID' })
  @ApiResponse({ status: 200, description: '{ voiceKey, uploadUrl, expiresIn }' })
  @ApiResponse({ status: 403, description: 'Not a participant, or conversation not available' })
  @ApiResponse({ status: 409, description: 'CONVERSATION_CLOSED' })
  async createVoiceUpload(
    @Request() req: AuthenticatedRequest,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    // The length is validated here and checked again, with the object, when the message is sent
    @Body() _dto: VoiceUploadDto
  ) {
    return this.chatService.createVoiceUpload(req.user.sub, conversationId);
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
    // Push fallback for a recipient who is not watching; not awaited, never changes the answer
    void Promise.resolve(
      this.gateway.pushConversationClosed({ conversationId, closedBy: closed.closedBy })
    ).catch(() => undefined); // the gateway logs its own failures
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
