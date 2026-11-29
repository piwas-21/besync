/**
 * Profile pause (T-075)
 *
 * GET /profile/pause  - current state
 * PUT /profile/pause  - { paused } hide me from / show me to new people (idempotent, free)
 *
 * @module Identity/ProfilePause
 */

import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Put,
  Request,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import type { AuthenticatedRequest } from '../types/authenticated-request';
import { ProfilePauseService } from '../services/profile-pause.service';
import { SetProfilePauseDto, type ProfilePauseState } from '../dto/profile-pause.dto';

@ApiTags('Profiles')
@Controller('profile')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class ProfilePauseController {
  constructor(private readonly pauseService: ProfilePauseService) {}

  @Get('pause')
  @ApiOperation({ summary: 'Is my profile hidden from new people?' })
  @ApiResponse({ status: 200, description: '{ paused, pausedAt }' })
  get(@Request() req: AuthenticatedRequest): Promise<ProfilePauseState> {
    return this.pauseService.get(req.user.sub);
  }

  @Put('pause')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Hide my profile from new people (or show it again)',
    description:
      'Free. Existing matches and chats keep working. While paused you can browse, but a new ' +
      'like or Sync Signal from you returns 409 PROFILE_PAUSED.',
  })
  @ApiResponse({ status: 200, description: '{ paused, pausedAt }' })
  set(
    @Request() req: AuthenticatedRequest,
    @Body() dto: SetProfilePauseDto
  ): Promise<ProfilePauseState> {
    return this.pauseService.set(req.user.sub, dto.paused);
  }
}
