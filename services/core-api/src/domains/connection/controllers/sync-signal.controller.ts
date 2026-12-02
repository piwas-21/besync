/**
 * Sync Signal Controller
 *
 * REST endpoints for BeSync's enhanced Super Like feature.
 *
 * Endpoints:
 * - POST /sync-signal/send - Send a Sync Signal
 * - GET /sync-signal/received - Get received (not yet accepted) signals
 * - POST /sync-signal/:signalId/accept - Accept a signal: match + conversation (T-225)
 * - GET /sync-signal/remaining - Get remaining signals for today
 *
 * @module SyncSignalController
 */

import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  ParseUUIDPipe,
  Query,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../../identity/guards/jwt-auth.guard';
import { UserRateLimit, type UserRateLimitOptions } from '../../safety/guards/user-throttler.guard';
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
  AcceptSignalResponseDto,
} from '../dto/sync-signal.dto';

/** Accepts per user: 30 per minute (same as the like-back). */
export const SIGNAL_ACCEPT_RATE_LIMIT: UserRateLimitOptions = {
  name: 'sync-signal-accept',
  limit: 30,
  ttl: 60 * 1000,
};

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
      'Returns the newest non-expired, not yet accepted Sync Signals received by the user, each with the item the sender reacted to (optional limit, default 100, max 200)',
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
   * Accept a received Sync Signal: ACTIVE match + conversation, signal marked answered (T-225)
   */
  @Post(':signalId/accept')
  @HttpCode(HttpStatus.OK)
  @SkipThrottle({ default: true, short: true, medium: true, long: true })
  @UserRateLimit(SIGNAL_ACCEPT_RATE_LIMIT)
  @ApiOperation({
    summary: 'Accept a received Sync Signal (match)',
    description:
      'Only the receiver. Creates (or reuses) the ACTIVE match and its conversation and marks ' +
      'the signal answered. Idempotent. Spends no daily like and no Sync Signal. Unknown, ' +
      'expired, not yours, sender gone/paused or blocked: the same 404.',
  })
  @ApiResponse({ status: HttpStatus.OK, type: AcceptSignalResponseDto })
  @ApiResponse({ status: HttpStatus.FORBIDDEN, description: 'Your account is not active' })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'Sync Signal not found' })
  @ApiResponse({
    status: HttpStatus.CONFLICT,
    description: 'PROFILE_PAUSED (resume first) or YOUR_TURN_LIMIT',
  })
  async acceptSignal(
    @Request() req: AuthenticatedRequest,
    @Param('signalId', new ParseUUIDPipe()) signalId: string
  ): Promise<AcceptSignalResponseDto> {
    const userId = req.user.sub;
    // T-073: too many conversations waiting on this user -> 409 YOUR_TURN_LIMIT. Checked only
    // for a new match, after the pause/404 checks, so a repeat accept returns the same ids.
    return this.syncSignalService.acceptSignal(userId, signalId, {
      beforeNewMatch: () => this.yourTurn.assertBelowCap(userId),
    });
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
