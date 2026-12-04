/**
 * Discovery Controller: REST endpoints for the discovery feed, likes, passes and the saved filter
 * settings (`/discovery/...`). Swagger metadata lives in `discovery.controller.docs.ts`.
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
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../identity/guards/jwt-auth.guard';
import { DiscoveryService } from '../services/discovery.service';
import { YourTurnService } from '../../communication/services/your-turn.service';
import { PassUndoService } from '../services/pass-undo.service';
import * as Limit from './discovery-rate-limits';
import { PerUserLimit } from './discovery.controller.throttle';
import * as Doc from './discovery.controller.docs';
import { LikeProfileDto, PassProfileDto } from '../dto/discovery.dto';
import { DiscoveryFeedQueryDto } from '../dto/discovery-filters.dto';
import { DiscoveryCountService } from '../services/discovery-count.service';
import { DiscoveryFilterSettingsService } from '../services/discovery-filter-settings.service';

interface AuthenticatedRequest extends Request {
  user: { sub: string; email: string; isPremium?: boolean };
}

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

  /** The discovery feed (card stack): profiles filtered by preferences, karma and daily limits. */
  @Get('feed')
  @Doc.DocFeed()
  async getFeed(@Request() req: AuthenticatedRequest, @Query() query?: DiscoveryFeedQueryDto) {
    const isPremium = req.user.isPremium ?? false;
    return this.discoveryService.getDiscoveryFeed(req.user.sub, isPremium, query);
  }

  /** "Show N people": an approximate count for the same query as the feed. */
  @Get('filters/count')
  @PerUserLimit(Limit.FILTER_COUNT_RATE_LIMIT)
  @Doc.DocFilterCount()
  async countFilters(@Request() req: AuthenticatedRequest, @Query() query?: DiscoveryFeedQueryDto) {
    return this.filterCount.count(req.user.sub, query ?? {}, req.user.isPremium === true);
  }

  @Get('filters')
  @Doc.DocFilterSettings()
  async getFilterSettings(@Request() req: AuthenticatedRequest) {
    return this.filterSettings.get(req.user.sub, req.user.isPremium === true);
  }

  /**
   * Save the filter settings. At most 3 dealbreakers; they are mutual (the other person's feed
   * checks them against you).
   */
  @Put('filters')
  @PerUserLimit(Limit.FILTER_SETTINGS_RATE_LIMIT)
  @Doc.DocSaveFilterSettings()
  async saveFilterSettings(
    @Request() req: AuthenticatedRequest,
    @Body() body: DiscoveryFeedQueryDto
  ) {
    return this.filterSettings.save(req.user.sub, body, req.user.isPremium === true);
  }

  /** The one-time "we moved your Vault preferences" line was shown (T-222). */
  @Post('filters/notice-ack')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Doc.DocVaultNotice()
  async acknowledgeVaultNotice(@Request() req: AuthenticatedRequest) {
    await this.filterSettings.acknowledgeNotice(req.user.sub);
  }

  @Delete('filters')
  @HttpCode(HttpStatus.OK)
  @Doc.DocResetFilters()
  async resetFilterSettings(@Request() req: AuthenticatedRequest) {
    return this.filterSettings.reset(req.user.sub, req.user.isPremium === true);
  }

  /** Like a profile (express interest). */
  @Post('like')
  @Doc.DocLike()
  async likeProfile(@Request() req: AuthenticatedRequest, @Body() dto: LikeProfileDto) {
    const userId = req.user.sub;
    // T-073: too many conversations waiting on this user -> 409 YOUR_TURN_LIMIT
    await this.yourTurn.assertBelowCap(userId);
    // Premium comes from the server's own subscription check (JWT strategy), never the body
    const { targetType, targetId, note, privateNote } = dto;
    return this.discoveryService.likeProfile(
      userId,
      dto.toUserId,
      { targetType, targetId, note, privateNote },
      req.user.isPremium === true
    );
  }

  /** The user's own live likes. The only endpoint that returns `privateNote`, and only to the liker. */
  @Get('likes/sent')
  @Doc.DocSentLikes()
  async sentLikes(@Request() req: AuthenticatedRequest) {
    return this.discoveryService.getSentLikes(req.user.sub);
  }

  /** Pass on a profile (skip). */
  @Post('pass')
  @PerUserLimit(Limit.PASS_RATE_LIMIT)
  @Doc.DocPass()
  async passProfile(@Request() req: AuthenticatedRequest, @Body() dto: PassProfileDto) {
    const userId = req.user.sub;
    return this.discoveryService.passProfile(userId, dto.toUserId);
  }

  /** Take back the last pass (free, one step). Only a pass can be undone. */
  @Post('pass/undo')
  @HttpCode(HttpStatus.OK)
  @PerUserLimit(Limit.PASS_UNDO_RATE_LIMIT)
  @Doc.DocUndoPass()
  async undoPass(@Request() req: AuthenticatedRequest) {
    return this.passUndo.undo(req.user.sub);
  }

  /** Whether an undo is available (used by the app after a restart). Does not spend the step. */
  @Get('pass/undo')
  @Doc.DocUndoAvailability()
  async undoAvailability(@Request() req: AuthenticatedRequest) {
    return { available: await this.passUndo.isAvailable(req.user.sub) };
  }
}
