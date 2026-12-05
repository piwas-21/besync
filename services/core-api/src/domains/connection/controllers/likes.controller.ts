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
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../../identity/guards/jwt-auth.guard';
import { asPromise } from '../../../common/async/as-promise';
import { UserRateLimit } from '../../safety/guards/user-throttler.guard';
import { YourTurnService } from '../../communication/services/your-turn.service';
import { ReceivedLikesService } from '../services/received-likes.service';
import {
  ApiLikesDismiss,
  ApiLikesLikeBack,
  ApiLikesList,
  ApiLikesNext,
  ApiLikesSummary,
} from './likes.controller.docs';
import {
  LIKES_DISMISS_RATE_LIMIT,
  LIKES_LIKE_BACK_RATE_LIMIT,
  LIKES_LIST_RATE_LIMIT,
  LIKES_NEXT_RATE_LIMIT,
  LIKES_SUMMARY_RATE_LIMIT,
} from './likes.rate-limits';

export {
  LIKES_DISMISS_RATE_LIMIT,
  LIKES_LIKE_BACK_RATE_LIMIT,
  LIKES_LIST_RATE_LIMIT,
  LIKES_NEXT_RATE_LIMIT,
  LIKES_SUMMARY_RATE_LIMIT,
};

interface AuthenticatedRequest extends Request {
  user: { sub: string; email: string; isPremium?: boolean };
}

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
  @ApiLikesSummary()
  summary(@Request() req: AuthenticatedRequest) {
    return this.receivedLikes.getSummary(req.user.sub, req.user.isPremium === true);
  }

  @Get('likes/received/next')
  @SkipThrottle({ default: true, short: true, medium: true, long: true })
  @UserRateLimit(LIKES_NEXT_RATE_LIMIT)
  @ApiLikesNext()
  next(@Request() req: AuthenticatedRequest) {
    return this.receivedLikes.getNext(req.user.sub);
  }

  @Post('likes/received/:likeId/like-back')
  @HttpCode(HttpStatus.OK)
  @SkipThrottle({ default: true, short: true, medium: true, long: true })
  @UserRateLimit(LIKES_LIKE_BACK_RATE_LIMIT)
  @ApiLikesLikeBack()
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
  @ApiLikesList()
  list(@Request() req: AuthenticatedRequest) {
    // A non-Premium caller is refused through the promise, like every other failure here.
    return asPromise(() => {
      this.assertPremium(req);
      return this.receivedLikes.getList(req.user.sub);
    });
  }

  @Post('likes/received/:likeId/dismiss')
  @HttpCode(HttpStatus.NO_CONTENT)
  @SkipThrottle({ default: true, short: true, medium: true, long: true })
  @UserRateLimit(LIKES_DISMISS_RATE_LIMIT)
  @ApiLikesDismiss()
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
