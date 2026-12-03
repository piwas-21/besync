/** Chat REST endpoints (real-time messaging runs through the WebSocket gateway). */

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
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../identity/guards/jwt-auth.guard';
import type { AuthenticatedRequest } from '../../identity/types/authenticated-request';
import { ChatService } from '../services/chat.service';
import { ReadReceiptsService } from '../services/read-receipts.service';
import { UserRateLimit } from '../../safety/guards/user-throttler.guard';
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
import {
  DocCloseConversation,
  DocCreateConversation,
  DocCreateVoiceUpload,
  DocGetConversations,
  DocGetMessages,
  DocGetSettings,
  DocGetYourTurn,
  DocUpdateSettings,
  VOICE_UPLOAD_RATE_LIMIT,
} from './chat.controller.docs';

export { VOICE_UPLOAD_RATE_LIMIT };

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
  @DocGetConversations()
  async getConversations(@Request() req: AuthenticatedRequest, @Query() query: ListLimitQueryDto) {
    return this.chatService.getUserConversations(req.user.sub, query.limit);
  }

  @Get('your-turn')
  @DocGetYourTurn()
  async getYourTurn(@Request() req: AuthenticatedRequest) {
    return this.yourTurn.getStatus(req.user.sub);
  }

  @Get('settings')
  @DocGetSettings()
  async getSettings(@Request() req: AuthenticatedRequest): Promise<ChatSettingsDto> {
    return this.receipts.getSettings(req.user.sub);
  }

  @Patch('settings')
  @DocUpdateSettings()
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
  @DocCreateVoiceUpload()
  async createVoiceUpload(
    @Request() req: AuthenticatedRequest,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    // The length is validated here and checked again, with the object, when the message is sent
    @Body() _dto: VoiceUploadDto
  ) {
    return this.chatService.createVoiceUpload(req.user.sub, conversationId);
  }

  @Get('conversations/:conversationId/messages')
  @DocGetMessages()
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
  @DocCloseConversation()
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
  @DocCreateConversation()
  async createConversation(
    @Request() req: AuthenticatedRequest,
    @Param('matchId', ParseUUIDPipe) matchId: string
  ) {
    const conversationId = await this.chatService.createConversation(req.user.sub, matchId);
    return { conversationId };
  }
}
