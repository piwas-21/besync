/**
 * Sync Signal Controller
 *
 * REST endpoints for BeSync's enhanced Super Like feature.
 *
 * Endpoints:
 * - POST /sync-signal/send - Send a Sync Signal
 * - GET /sync-signal/received - Get received signals
 * - GET /sync-signal/remaining - Get remaining signals for today
 *
 * @module SyncSignalController
 */

import { Controller, Post, Get, Body, Query, UseGuards, Request, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../identity/guards/jwt-auth.guard';
import { ListLimitQueryDto } from '../../../common/pagination/list-limit-query.dto';
import { YourTurnService } from '../../communication/services/your-turn.service';
import {
  FREE_DAILY_LIMIT,
  PREMIUM_DAILY_LIMIT,
  SyncSignalService,
} from '../services/sync-signal.service';
import {
  SendSignalDto,
  SignalResponseDto,
  ReceivedSignalDto,
  RemainingSignalsDto,
} from '../dto/sync-signal.dto';

interface AuthenticatedRequest extends Request {
  user: {
    sub: string;
    email: string;
    isPremium?: boolean;
  };
}

@ApiTags('Sync Signal')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('sync-signal')
export class SyncSignalController {
  constructor(
    private readonly syncSignalService: SyncSignalService,
    private readonly yourTurn: YourTurnService
  ) {}

  /**
   * Send a Sync Signal to another user
   *
   * BeSync Differentiators:
   * - 1 FREE/day for all users (competitors: premium only)
   * - Mandatory "Why" message (intentionality)
   * - Karma boost: +0.2 sender, +0.5 receiver
   */
  @Post('send')
  @ApiOperation({
    summary: 'Send a Sync Signal (Super Like)',
    description:
      'Send a Sync Signal to express special interest. Includes mandatory message. ' +
      'Requires a verified email or phone. ' +
      'Free users: 1/day. Premium users: 5/day.',
  })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Signal sent successfully',
    type: SignalResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid request or signal to yourself',
  })
  @ApiResponse({
    status: HttpStatus.FORBIDDEN,
    description: 'Sender has no verified email or phone',
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Target user not found (also returned for inactive or blocked users)',
  })
  @ApiResponse({
    status: HttpStatus.CONFLICT,
    description: 'A Sync Signal to this user was already sent',
  })
  @ApiResponse({
    status: HttpStatus.TOO_MANY_REQUESTS,
    description: 'Daily Sync Signal limit reached',
  })
  async sendSignal(
    @Request() req: AuthenticatedRequest,
    @Body() dto: SendSignalDto
  ): Promise<SignalResponseDto> {
    const userId = req.user.sub;
    const isPremium = req.user.isPremium ?? false;

    // T-073: too many conversations waiting on this user -> 409 YOUR_TURN_LIMIT
    await this.yourTurn.assertBelowCap(userId);
    const target =
      dto.targetType && dto.targetId ? { type: dto.targetType, id: dto.targetId } : undefined;
    return this.syncSignalService.sendSignal(userId, dto.toUserId, dto.message, isPremium, target);
  }

  /**
   * Get signals received by the authenticated user
   */
  @Get('received')
  @ApiOperation({
    summary: 'Get received Sync Signals',
    description:
      'Returns the newest non-expired Sync Signals received by the user (optional limit, default 100, max 200)',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'List of received signals',
    type: [ReceivedSignalDto],
  })
  async getReceivedSignals(
    @Request() req: AuthenticatedRequest,
    @Query() query: ListLimitQueryDto = {}
  ): Promise<ReceivedSignalDto[]> {
    const userId = req.user.sub;
    return this.syncSignalService.getReceivedSignals(userId, query.limit);
  }

  /**
   * Get remaining signals for today
   */
  @Get('remaining')
  @ApiOperation({
    summary: 'Get remaining Sync Signals for today',
    description: 'Returns count of signals remaining and daily limit based on subscription',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Remaining signals info',
    type: RemainingSignalsDto,
  })
  async getRemainingSignals(@Request() req: AuthenticatedRequest): Promise<RemainingSignalsDto> {
    const userId = req.user.sub;
    const isPremium = req.user.isPremium ?? false;
    const remaining = await this.syncSignalService.getRemainingSignals(userId, isPremium);

    return {
      remaining,
      dailyLimit: isPremium ? PREMIUM_DAILY_LIMIT : FREE_DAILY_LIMIT,
      isPremium,
    };
  }
}
