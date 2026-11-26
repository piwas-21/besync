/**
 * Subscription Controller
 *
 * GET  /subscription/me      - current premium status
 * POST /subscription/sync    - pull purchases from RevenueCat (restore / webhook lag)
 * POST /subscription/pause   - Flex pause (409 when not allowed)
 * POST /subscription/resume  - resume a paused subscription (409 when not paused)
 *
 * @module Subscription
 */

import { Controller, Get, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../identity/guards/jwt-auth.guard';
import { CurrentUser } from '../../identity/decorators/current-user.decorator';
import { SubscriptionService } from '../services/subscription.service';
import { SubscriptionStatusDto } from '../dto/subscription-status.dto';

@ApiTags('Subscription')
@Controller('subscription')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class SubscriptionController {
  constructor(private readonly subscriptionService: SubscriptionService) {}

  @Get('me')
  @ApiOperation({ summary: 'Current Premium status, limits and pauses left' })
  @ApiResponse({ status: HttpStatus.OK, type: SubscriptionStatusDto })
  getMe(@CurrentUser('id') userId: string): Promise<SubscriptionStatusDto> {
    return this.subscriptionService.getStatus(userId);
  }

  @Post('sync')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sync purchases from RevenueCat (restore purchases)' })
  @ApiResponse({ status: HttpStatus.OK, type: SubscriptionStatusDto })
  sync(@CurrentUser('id') userId: string): Promise<SubscriptionStatusDto> {
    return this.subscriptionService.sync(userId);
  }

  @Post('pause')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Pause Premium; remaining days are kept' })
  @ApiResponse({
    status: HttpStatus.CONFLICT,
    description: 'No active Premium, already paused or no pauses left',
  })
  pause(@CurrentUser('id') userId: string): Promise<SubscriptionStatusDto> {
    return this.subscriptionService.pause(userId);
  }

  @Post('resume')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resume a paused Premium' })
  @ApiResponse({ status: HttpStatus.CONFLICT, description: 'Premium is not paused' })
  resume(@CurrentUser('id') userId: string): Promise<SubscriptionStatusDto> {
    return this.subscriptionService.resume(userId);
  }
}
