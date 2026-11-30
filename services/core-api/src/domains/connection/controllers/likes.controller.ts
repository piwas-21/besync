/**
 * Likes Controller (T-119 / T-125 / T-221)
 *
 * - GET /discovery/likes/received/summary - count + liked items (any user, no sender data)
 * - GET /discovery/likes/received/next - the next like, one at a time, unblurred (any user)
 * - POST /discovery/likes/received/:likeId/like-back - like back, no daily pick spent (any user)
 * - POST /discovery/likes/received/:likeId/dismiss - "Not for me" (any user)
 * - GET /discovery/likes/received - the whole list at once (Premium)
 *
 * @module Connection/Likes
 */

import {
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  HttpStatus,
  Request,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../../identity/guards/jwt-auth.guard';
import { UserRateLimit, type UserRateLimitOptions } from '../../safety/guards/user-throttler.guard';
import { YourTurnService } from '../../communication/services/your-turn.service';
import { ReceivedLikesService } from '../services/received-likes.service';

interface AuthenticatedRequest extends Request {
  user: { sub: string; email: string; isPremium?: boolean };
}

/** Received-likes summary per user: 60 per minute (polled for the tab badge). */
export const LIKES_SUMMARY_RATE_LIMIT: UserRateLimitOptions = {
  name: 'likes-received-summary',
  limit: 60,
  ttl: 60 * 1000,
};

/** Received-likes list per user: 30 per minute. Own limit, not the profile-view one. */
export const LIKES_LIST_RATE_LIMIT: UserRateLimitOptions = {
  name: 'likes-received-list',
  limit: 30,
  ttl: 60 * 1000,
};

/** The one-at-a-time view per user: 60 per minute (one read per card, plus refreshes). */
export const LIKES_NEXT_RATE_LIMIT: UserRateLimitOptions = {
  name: 'likes-received-next',
  limit: 60,
  ttl: 60 * 1000,
};

/** Like-backs per user: 30 per minute. */
export const LIKES_LIKE_BACK_RATE_LIMIT: UserRateLimitOptions = {
  name: 'likes-received-like-back',
  limit: 30,
  ttl: 60 * 1000,
};

/** Dismissals per user: 60 per minute. */
export const LIKES_DISMISS_RATE_LIMIT: UserRateLimitOptions = {
  name: 'likes-received-dismiss',
  limit: 60,
  ttl: 60 * 1000,
};

@ApiTags('Discovery')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('discovery')
export class LikesController {
  constructor(
    private readonly receivedLikes: ReceivedLikesService,
    private readonly yourTurn: YourTurnService
  ) {}

  @Get('likes/received/summary')
  @SkipThrottle({ default: true, short: true, medium: true, long: true })
  @UserRateLimit(LIKES_SUMMARY_RATE_LIMIT)
  @ApiOperation({
    summary: 'Received likes: count and liked items (never who)',
    description:
      'Any signed-in user. Returns { count, identityVisible, items[{ target }], truncated } ' +
      '(truncated: count is more than the items returned) with no sender data. Same filter ' +
      'for everyone and the same as the next/list views, so the free counter equals what the ' +
      'one-at-a-time view shows (T-221). identityVisible: the caller may fetch the full list.',
  })
  @ApiResponse({ status: HttpStatus.OK, description: '{ count, identityVisible, items }' })
  async summary(@Request() req: AuthenticatedRequest) {
    return this.receivedLikes.getSummary(req.user.sub, req.user.isPremium === true);
  }

  @Get('likes/received/next')
  @SkipThrottle({ default: true, short: true, medium: true, long: true })
  @UserRateLimit(LIKES_NEXT_RATE_LIMIT)
  @ApiOperation({
    summary: 'The next received like with the liker, the liked item and the comment',
    description:
      'Any signed-in user (free: one at a time, never blurred). Returns { like, count }: ' +
      '`like` is null when nobody is waiting, `count` includes it. Comments first, then newest ' +
      'first. Blocked, reported, matched, dismissed, paused, deleted and expired are left out, ' +
      'the same filter as the count.',
  })
  @ApiResponse({ status: HttpStatus.OK, description: '{ like, count }' })
  async next(@Request() req: AuthenticatedRequest) {
    return this.receivedLikes.getNext(req.user.sub);
  }

  @Post('likes/received/:likeId/like-back')
  @HttpCode(HttpStatus.OK)
  @SkipThrottle({ default: true, short: true, medium: true, long: true })
  @UserRateLimit(LIKES_LIKE_BACK_RATE_LIMIT)
  @ApiOperation({
    summary: 'Like back a received like (any user, spends no daily like)',
    description:
      'The like must be one the caller can see (404 otherwise). Same result as POST ' +
      '/discovery/like: { success, isMatch, matchId?, openingContext? }.',
  })
  @ApiResponse({ status: HttpStatus.OK, description: '{ success, isMatch }' })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'Like not found' })
  async likeBack(
    @Request() req: AuthenticatedRequest,
    @Param('likeId', new ParseUUIDPipe()) likeId: string
  ) {
    // T-073: too many conversations waiting on this user -> 409 YOUR_TURN_LIMIT, like POST /discovery/like
    await this.yourTurn.assertBelowCap(req.user.sub);
    return this.receivedLikes.likeBack(req.user.sub, likeId, req.user.isPremium === true);
  }

  @Get('likes/received')
  @SkipThrottle({ default: true, short: true, medium: true, long: true })
  @UserRateLimit(LIKES_LIST_RATE_LIMIT)
  @ApiOperation({
    summary: 'Received likes with target, note and liker details (Premium)',
    description:
      'Carries the target, the note and a liker { id, displayName, age, photoUrl, verified }. ' +
      'Never the sender private note. 403 PREMIUM_REQUIRED without Premium.',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: '{ likes, total, truncated } (truncated: total is more than the likes returned)',
  })
  @ApiResponse({ status: HttpStatus.FORBIDDEN, description: 'PREMIUM_REQUIRED' })
  async list(@Request() req: AuthenticatedRequest) {
    this.assertPremium(req);
    return this.receivedLikes.getList(req.user.sub);
  }

  @Post('likes/received/:likeId/dismiss')
  @HttpCode(HttpStatus.NO_CONTENT)
  @SkipThrottle({ default: true, short: true, medium: true, long: true })
  @UserRateLimit(LIKES_DISMISS_RATE_LIMIT)
  @ApiOperation({
    summary: 'Dismiss a received like ("Not for me", any user)',
    description:
      'Hides the like from the receiver. Always 204, whether or not it matched, so it says ' +
      'nothing about which like ids exist. The liker never sees the dismissal.',
  })
  @ApiResponse({ status: HttpStatus.NO_CONTENT, description: 'Done' })
  async dismiss(
    @Request() req: AuthenticatedRequest,
    @Param('likeId', new ParseUUIDPipe()) likeId: string
  ): Promise<void> {
    await this.receivedLikes.dismiss(req.user.sub, likeId);
  }

  private assertPremium(req: AuthenticatedRequest): void {
    if (!req.user.isPremium) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'Forbidden',
        message: 'Premium is required to see who liked you',
        code: 'PREMIUM_REQUIRED',
      });
    }
  }
}
