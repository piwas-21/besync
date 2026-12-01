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
 * - GET /discovery/filters/count - Approximate "Show N people" count (T-217)
 * - GET/PUT/DELETE /discovery/filters - Saved filter settings, per account (T-217)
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
  Put,
  Delete,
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
import { DiscoveryCountService } from '../services/discovery-count.service';
import { DiscoveryFilterSettingsService } from '../services/discovery-filter-settings.service';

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

/**
 * Filter counts per user: 30 per minute; 400s do not count. With the rounding and the cap this
 * keeps the count from working as a probe.
 */
export const FILTER_COUNT_RATE_LIMIT: UserRateLimitOptions = {
  name: 'discovery-filter-count',
  limit: 30,
  ttl: 60 * 1000,
};

/** Saving filters per user: 30 per minute. */
export const FILTER_SETTINGS_RATE_LIMIT: UserRateLimitOptions = {
  name: 'discovery-filter-settings',
  limit: 30,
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
    private readonly passUndo: PassUndoService,
    private readonly filterCount: DiscoveryCountService,
    private readonly filterSettings: DiscoveryFilterSettingsService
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
      'Premium users get 25. Ordered by karma score. Optional filters; the Premium ones ' +
      '(`premiumKeys` of GET /discovery/filters) are ignored for a caller without Premium and named in ' +
      '`filters.paused`. The effective filters are returned as `filters`.',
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
   * "Show N people": an approximate count for the same query as the feed.
   */
  @Get('filters/count')
  @SkipThrottle({ default: true, short: true, medium: true, long: true })
  @UserRateLimit(FILTER_COUNT_RATE_LIMIT)
  @ApiOperation({
    summary: 'Approximate count for a filter set',
    description:
      'Same query as the feed. Rounded up to a multiple of 5 and capped at 50 (`capped`), so it ' +
      "cannot single out one profile. Respects blocks, pauses, exclusions and other people's " +
      'dealbreakers. When low, `advice` names the dealbreaker whose removal adds the most people.',
  })
  @ApiResponse({ status: HttpStatus.OK, description: '{ count, capped, advice? }' })
  async countFilters(@Request() req: AuthenticatedRequest, @Query() query?: DiscoveryFeedQueryDto) {
    return this.filterCount.count(req.user.sub, query ?? {}, req.user.isPremium === true);
  }

  @Get('filters')
  @ApiOperation({
    summary: 'Saved filter settings (follow the account)',
    description:
      'Also `premiumKeys` (the Premium filters), `premium` and `paused` (Premium keys with a saved ' +
      'value while the caller has no Premium).',
  })
  async getFilterSettings(@Request() req: AuthenticatedRequest) {
    return this.filterSettings.get(req.user.sub, req.user.isPremium === true);
  }

  /**
   * Save the filter settings. At most 3 dealbreakers; they are mutual (the other person's feed
   * checks them against you).
   */
  @Put('filters')
  @SkipThrottle({ default: true, short: true, medium: true, long: true })
  @UserRateLimit(FILTER_SETTINGS_RATE_LIMIT)
  @ApiOperation({
    summary: 'Save filter settings (replaces them)',
    description:
      'Without Premium: saved Premium values are kept when absent from the body, `ANY` or `clear` ' +
      'removes one, and a new Premium value or dealbreaker is 403 PREMIUM_FILTER_REQUIRED.',
  })
  async saveFilterSettings(
    @Request() req: AuthenticatedRequest,
    @Body() body: DiscoveryFeedQueryDto
  ) {
    return this.filterSettings.save(req.user.sub, body, req.user.isPremium === true);
  }

  /** The one-time "we moved your Vault preferences" line was shown (T-222). */
  @Post('filters/notice-ack')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Mark the Vault move notice as shown' })
  async acknowledgeVaultNotice(@Request() req: AuthenticatedRequest) {
    await this.filterSettings.acknowledgeNotice(req.user.sub);
  }

  @Delete('filters')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reset the saved filter settings' })
  async resetFilterSettings(@Request() req: AuthenticatedRequest) {
    return this.filterSettings.reset(req.user.sub, req.user.isPremium === true);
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
