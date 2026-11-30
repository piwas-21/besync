/**
 * Profile Controller
 *
 * User profile management endpoints
 *
 * @module Identity/Profile
 */

import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  ParseUUIDPipe,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiParam } from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { UserRateLimit } from '../../safety/guards/user-throttler.guard';
import {
  PROFILE_LOCATION_RATE_LIMIT,
  PROFILE_VIEW_RATE_LIMIT,
} from '../constants/profile-rate-limits';
import type { AuthenticatedRequest } from '../types/authenticated-request';
import { ProfileService } from '../services/profile.service';
import { CreateProfileDto } from '../dto/create-profile.dto';
import { UpdateProfileDto } from '../dto/update-profile.dto';
import { VoiceUploadRequestDto } from '../dto/voice-prompt.dto';
import {
  buildProfileOptions,
  type ProfileOptionsResponse,
} from '../constants/profile-options.response';

// The limits live in constants/profile-rate-limits.ts (the service needs them too).
export { PROFILE_VIEW_RATE_LIMIT, PROFILE_LOCATION_RATE_LIMIT };

@ApiTags('Profiles')
@Controller('profiles')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class ProfileController {
  constructor(private readonly profileService: ProfileService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create user profile' })
  @ApiResponse({ status: 201, description: 'Profile created successfully' })
  @ApiResponse({ status: 400, description: 'Validation error (e.g., under 18)' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 409, description: 'Profile already exists' })
  async create(@Request() req: AuthenticatedRequest, @Body() createProfileDto: CreateProfileDto) {
    return this.profileService.create(req.user.sub, createProfileDto);
  }

  @Get('me')
  @ApiOperation({
    summary: 'Get my profile',
    description:
      'Owner view. Includes `completeness`: { score: integer 0-100, items: all 11 checklist ' +
      'items in fixed order, each { key, done, weight, keyField } }. Derived on read; religion, ' +
      'politics and star sign are never counted.',
  })
  @ApiResponse({ status: 200, description: 'Profile retrieved successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'Profile not found' })
  async getMyProfile(@Request() req: AuthenticatedRequest) {
    return this.profileService.findByUserId(req.user.sub);
  }

  @Patch('me')
  @ApiOperation({
    summary: 'Update my profile',
    description:
      'Partial update. Includes the profile details (height, job, city, lifestyle, languages, ' +
      'interests, looking for, star sign): null clears a scalar, null or [] clears a list. ' +
      'religion and politics are rejected here (400): use PUT /profiles/me/sensitive/:field. ' +
      'Moving your own position (latitude/longitude, on the ~1 km distance grid) is limited to 20 ' +
      'changes per 24 h: 429 with code LOCATION_RATE_LIMITED, nothing is written.',
  })
  @ApiResponse({ status: 200, description: 'Profile updated successfully' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'Profile not found' })
  @ApiResponse({ status: 429, description: 'Too many position changes (LOCATION_RATE_LIMITED)' })
  async updateMyProfile(
    @Request() req: AuthenticatedRequest,
    @Body() updateProfileDto: UpdateProfileDto
  ) {
    return this.profileService.update(req.user.sub, updateProfileDto);
  }

  // Declared before ':id' so "options" is never parsed as a profile id.
  @Get('options')
  @ApiOperation({
    summary: 'Option lists and limits for the profile details (keys only)',
    description:
      'Enums, interest/looking-for/language keys and limits for PATCH /profiles/me. Labels, ' +
      'emoji and translations live in the mobile i18n files. `version` changes with any list.',
  })
  @ApiResponse({ status: 200, description: 'Option lists and limits' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  getOptions(): ProfileOptionsResponse {
    return buildProfileOptions();
  }

  @Get(':id')
  @UserRateLimit(PROFILE_VIEW_RATE_LIMIT)
  @ApiOperation({ summary: 'Get user profile by ID (public view)' })
  @ApiParam({ name: 'id', description: 'Profile ID or user ID (UUID)' })
  @ApiResponse({ status: 200, description: 'Public profile retrieved successfully' })
  @ApiResponse({ status: 400, description: 'Invalid UUID' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({
    status: 404,
    description: 'Profile not found (also returned for inactive, deleted or blocked users)',
  })
  async getProfile(@Request() req: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.profileService.findPublicById(req.user.sub, id);
  }

  // ============================================================
  // VOICE PROMPTS
  // ============================================================

  @Post('me/voice-prompt')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get presigned upload URL for voice prompt' })
  @ApiResponse({ status: 200, description: 'Upload URL generated' })
  @ApiResponse({ status: 404, description: 'Profile prompt not found' })
  async getVoiceUploadUrl(
    @Request() req: AuthenticatedRequest,
    @Body() dto: VoiceUploadRequestDto
  ) {
    return this.profileService.getVoiceUploadUrl(req.user.sub, dto.promptId, dto.duration);
  }

  @Delete('me/voice-prompt/:promptId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove voice from a profile prompt' })
  @ApiParam({ name: 'promptId', description: 'Profile prompt ID (UUID)' })
  @ApiResponse({ status: 204, description: 'Voice removed' })
  @ApiResponse({ status: 404, description: 'Profile prompt not found' })
  async removeVoicePrompt(
    @Request() req: AuthenticatedRequest,
    @Param('promptId') promptId: string
  ) {
    await this.profileService.removeVoicePrompt(req.user.sub, promptId);
  }
}
