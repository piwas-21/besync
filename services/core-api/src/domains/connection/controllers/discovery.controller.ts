/**
 * Discovery Controller
 *
 * REST endpoints for the discovery feed and user interactions.
 *
 * Endpoints:
 * - GET /discovery/feed - Get discovery feed (card stack)
 * - POST /discovery/like - Like a profile
 * - POST /discovery/pass - Pass on a profile
 * - POST /discovery/pass/undo - Take back the last pass (free, one step)
 * - GET /discovery/pass/undo - Is there a pass to take back?
 *
 * @module Connection/Discovery
 */

import {
  Controller,
  Get,
  Post,
  Body,
  UseGuards,
  Request,
  HttpStatus,
  HttpCode,
  Query,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../identity/guards/jwt-auth.guard';
import { DiscoveryService } from '../services/discovery.service';
import { YourTurnService } from '../../communication/services/your-turn.service';
import { SkipThrottle } from '@nestjs/throttler';
import { PassUndoService } from '../services/pass-undo.service';
import { UserRateLimit, type UserRateLimitOptions } from '../../safety/guards/user-throttler.guard';
import { LikeProfileDto, PassProfileDto } from '../dto/discovery.dto';
import { DiscoveryFeedQueryDto } from '../dto/discovery-filters.dto';

interface AuthenticatedRequest extends Request {
  user: {
    sub: string;
    email: string;
    isPremium?: boolean;
  };
}

/** Passes per user: 60 per minute (a generous ceiling, not a pacing tool). */
export const PASS_RATE_LIMIT: UserRateLimitOptions = {
  name: 'discovery-pass',
  limit: 60,
  ttl: 60 * 1000,
};

/** Undos per user: 60 per minute. 404s (nothing to undo, no longer available) do not count. */
export const PASS_UNDO_RATE_LIMIT: UserRateLimitOptions = {
  name: 'discovery-pass-undo',
  limit: 60,
  ttl: 60 * 1000,
};

@ApiTags('Discovery')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('discovery')
export class DiscoveryController {
  constructor(
    private readonly discoveryService: DiscoveryService,
    private readonly yourTurn: YourTurnService,
    private readonly passUndo: PassUndoService
  ) {}

  /**
   * Get the discovery feed (card stack)
   * Returns profiles filtered by preferences, karma, and daily limits.
   */
  @Get('feed')
  @ApiOperation({
    summary: 'Get discovery feed',
    description:
      'Returns a curated list of profiles. Free users get 10 picks/day, ' +
      'Premium users get 25. Ordered by karma score. Optional filters (all free) fall back ' +
      'to the Vault dealbreakers; the effective filters are returned as `filters`.',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Discovery feed returned',
  })
  async getFeed(@Request() req: AuthenticatedRequest, @Query() query?: DiscoveryFeedQueryDto) {
    const userId = req.user.sub;
    const isPremium = req.user.isPremium ?? false;
    return this.discoveryService.getDiscoveryFeed(userId, isPremium, query);
  }

  /**
   * Like a profile (express interest)
   */
  @Post('like')
  @ApiOperation({
    summary: 'Like a profile',
    description:
      'Express interest in a user. If mutual, creates a match. ' +
      'Likes expire after 72 hours (Feature 9). Free users get 10 likes a day, Premium 25 ' +
      "(a day starts at midnight in the user's timezone). Liking someone already liked today " +
      'spends no new pick.',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Like recorded, match status returned',
  })
  @ApiResponse({
    status: HttpStatus.TOO_MANY_REQUESTS,
    description: "DAILY_LIKES_REACHED: today's allowance is used up ({ code, dailyLimit })",
  })
  async likeProfile(@Request() req: AuthenticatedRequest, @Body() dto: LikeProfileDto) {
    const userId = req.user.sub;
    // T-073: too many conversations waiting on this user -> 409 YOUR_TURN_LIMIT
    await this.yourTurn.assertBelowCap(userId);
    // Premium comes from the server's own subscription check (JWT strategy), never the body
    return this.discoveryService.likeProfile(
      userId,
      dto.toUserId,
      {
        targetType: dto.targetType,
        targetId: dto.targetId,
        note: dto.note,
        privateNote: dto.privateNote,
      },
      req.user.isPremium === true
    );
  }

  /**
   * The user's own live likes. The only endpoint that returns `privateNote`, and only to
   * the liker.
   */
  @Get('likes/sent')
  @ApiOperation({ summary: 'Own sent likes, including the private note' })
  async sentLikes(@Request() req: AuthenticatedRequest) {
    return this.discoveryService.getSentLikes(req.user.sub);
  }

  /**
   * Pass on a profile (skip)
   */
  @Post('pass')
  @SkipThrottle({ default: true, short: true, medium: true, long: true })
  @UserRateLimit(PASS_RATE_LIMIT)
  @ApiOperation({
    summary: 'Pass on a profile',
    description:
      'Skip a profile without liking. BeSync intentionally does not ' +
      'permanently hide passed profiles (anti-dopamine: allow reconsideration).',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Pass recorded',
  })
  async passProfile(@Request() req: AuthenticatedRequest, @Body() dto: PassProfileDto) {
    const userId = req.user.sub;
    return this.discoveryService.passProfile(userId, dto.toUserId);
  }

  /**
   * Take back the last pass (free, one step). Only a pass can be undone.
   */
  @Post('pass/undo')
  @HttpCode(HttpStatus.OK)
  @SkipThrottle({ default: true, short: true, medium: true, long: true })
  @UserRateLimit(PASS_UNDO_RATE_LIMIT)
  @ApiOperation({
    summary: 'Undo the last pass',
    description:
      'Free, one step, no Premium gate. Returns the passed profile in the feed shape. ' +
      '404 NOTHING_TO_UNDO when there is no pass to take back (a like clears it, a second undo ' +
      'finds nothing); 404 UNDO_UNAVAILABLE when that person can no longer be shown (blocked, ' +
      'reported, paused, inactive, deleted, liked or matched). The step is spent either way.',
  })
  @ApiResponse({ status: HttpStatus.OK, description: '{ profile }' })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'NOTHING_TO_UNDO or UNDO_UNAVAILABLE' })
  async undoPass(@Request() req: AuthenticatedRequest) {
    return this.passUndo.undo(req.user.sub);
  }

  /**
   * Whether an undo is available (used by the app after a restart). Does not spend the step.
   */
  @Get('pass/undo')
  @ApiOperation({ summary: 'Is there a pass to undo?' })
  @ApiResponse({ status: HttpStatus.OK, description: '{ available }' })
  async undoAvailability(@Request() req: AuthenticatedRequest) {
    return { available: await this.passUndo.isAvailable(req.user.sub) };
  }
}
