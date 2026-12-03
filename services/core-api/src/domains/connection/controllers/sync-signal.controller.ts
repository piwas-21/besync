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
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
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
import {
  ApiAcceptSignal,
  ApiReceivedSignals,
  ApiRemainingSignals,
  ApiSendSignal,
} from './sync-signal.controller.docs';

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
  @ApiSendSignal()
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
  @ApiReceivedSignals()
  async getReceivedSignals(
    @Request() req: AuthenticatedRequest,
    @Query() query: ListLimitQueryDto = {}
  ): Promise<ReceivedSignalDto[]> {
    return this.syncSignalService.getReceivedSignals(req.user.sub, query.limit);
  }

  /**
   * Accept a received Sync Signal: ACTIVE match + conversation, signal marked answered (T-225)
   */
  @Post(':signalId/accept')
  @HttpCode(HttpStatus.OK)
  @SkipThrottle({ default: true, short: true, medium: true, long: true })
  @UserRateLimit(SIGNAL_ACCEPT_RATE_LIMIT)
  @ApiAcceptSignal()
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
  @ApiRemainingSignals()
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
