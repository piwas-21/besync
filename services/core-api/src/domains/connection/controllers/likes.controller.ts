/**
 * Likes Controller (T-119 / T-125)
 *
 * - GET /discovery/likes/received/summary - count + liked items (any user, never who)
 * - GET /discovery/likes/received - who liked, with liker details (Premium)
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
  constructor(private readonly receivedLikes: ReceivedLikesService) {}

  @Get('likes/received/summary')
  @SkipThrottle({ default: true, short: true, medium: true, long: true })
  @UserRateLimit(LIKES_SUMMARY_RATE_LIMIT)
  @ApiOperation({
    summary: 'Received likes: count and liked items (never who)',
    description:
      'Any signed-in user. Returns { count, identityVisible, items[{ target }], truncated } ' +
      '(truncated: count is more than the items returned) with no ' +
      'sender data. Free callers get no block filter (a recipient-controlled filter would ' +
      'be an oracle); Premium callers get the same filter as the list.',
  })
  @ApiResponse({ status: HttpStatus.OK, description: '{ count, identityVisible, items }' })
  async summary(@Request() req: AuthenticatedRequest) {
    return this.receivedLikes.getSummary(req.user.sub, req.user.isPremium === true);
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
    summary: 'Dismiss a received like ("Not for me", Premium)',
    description:
      'Hides the like from the receiver. Always 204, whether or not it matched, so it says ' +
      'nothing about which like ids exist. The liker never sees the dismissal.',
  })
  @ApiResponse({ status: HttpStatus.NO_CONTENT, description: 'Done' })
  @ApiResponse({ status: HttpStatus.FORBIDDEN, description: 'PREMIUM_REQUIRED' })
  async dismiss(
    @Request() req: AuthenticatedRequest,
    @Param('likeId', new ParseUUIDPipe()) likeId: string
  ): Promise<void> {
    this.assertPremium(req);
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
