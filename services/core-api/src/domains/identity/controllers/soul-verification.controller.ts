/**
 * Soul Verification Controller
 *
 * REST endpoints for BeSync Soul Verification.
 * Part of Sprint 2: Trust & Safety.
 *
 * @module SoulVerificationController
 */

import {
  Controller,
  Post,
  Get,
  Body,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  Request,
  HttpCode,
  HttpStatus,
  BadRequestException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiConsumes, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { SelfieUploadInterceptor } from '../interceptors/selfie-upload.interceptor';
import {
  UserRateLimit,
  VERIFICATION_INITIATE_RATE_LIMIT,
  VERIFICATION_UPLOAD_RATE_LIMIT,
} from '../../safety/guards/user-throttler.guard';
import { SoulVerificationService, VerificationStatus } from '../services/soul-verification.service';
import {
  InitiateVerificationDto,
  VerificationRequestResponseDto,
  UploadSelfieDto,
  VerificationResultDto,
  VerificationStatusDto,
} from '../dto/soul-verification.dto';

@ApiTags('Soul Verification')
@Controller('verification')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class SoulVerificationController {
  constructor(private readonly verificationService: SoulVerificationService) {}

  /**
   * Initiate Soul Verification
   *
   * Creates a verification request that expires in 15 minutes.
   * User must upload selfie within this window.
   */
  @Post('initiate')
  @HttpCode(HttpStatus.OK)
  @UserRateLimit(VERIFICATION_INITIATE_RATE_LIMIT)
  @ApiOperation({
    summary: 'Start Soul Verification',
    description: 'Initiate verification process. Returns request ID for selfie upload.',
  })
  @ApiResponse({
    status: 200,
    description: 'Verification request created',
    type: VerificationRequestResponseDto,
  })
  async initiateVerification(
    @Request() req: { user: { sub: string } },
    // validated by the DTO pipe (level), the handler itself does not read it
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    @Body() dto: InitiateVerificationDto
  ): Promise<VerificationRequestResponseDto> {
    const userId = req.user.sub;
    const request = await this.verificationService.createVerificationRequest(userId);

    return {
      id: request.id,
      status: request.status,
      expiresAt: request.expiresAt,
      message: 'Verification request created. Upload your selfie within 15 minutes.',
    };
  }

  /**
   * Upload selfie for verification
   *
   * Selfie is compared against the user's primary profile photo. Only a
   * positive comparison marks the account verified. The image is never
   * stored (GDPR compliant): it lives in memory for the request only.
   */
  @Post('upload-selfie')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(SelfieUploadInterceptor)
  // Keep below @UseInterceptors: the refund interceptor must wrap the upload
  // parsing so rejected files (400) do not use up the hourly quota.
  @UserRateLimit(VERIFICATION_UPLOAD_RATE_LIMIT)
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Upload verification selfie',
    description:
      'Upload live selfie (JPEG or PNG, max 5 MB) for face comparison. ' +
      'Image deleted after verification (GDPR compliant).',
  })
  @ApiResponse({
    status: 200,
    description: 'Verification result',
    type: VerificationResultDto,
  })
  @ApiResponse({ status: 400, description: 'Missing, too large or non-image file; bad request id' })
  async uploadSelfie(
    @Request() req: { user: { sub: string } },
    @Body() dto: UploadSelfieDto,
    @UploadedFile() file: Express.Multer.File | undefined
  ): Promise<VerificationResultDto> {
    if (!file?.buffer) {
      throw new BadRequestException('Selfie image is required');
    }

    const outcome = await this.verificationService.submitSelfie(
      req.user.sub,
      dto.requestId,
      file.buffer
    );

    return {
      id: outcome.id,
      status: outcome.status,
      verified: outcome.verified,
      reason: outcome.reason,
      badge: outcome.verified ? '🔮 Soul Verified' : undefined,
    };
  }

  /**
   * Get verification status
   */
  @Get('status')
  @ApiOperation({
    summary: 'Get verification status',
    description: 'Check if current user is Soul Verified (read from the account).',
  })
  @ApiResponse({
    status: 200,
    description: 'Verification status',
    type: VerificationStatusDto,
  })
  async getStatus(@Request() req: { user: { sub: string } }): Promise<VerificationStatusDto> {
    const state = await this.verificationService.getUserVerificationState(req.user.sub);
    const isVerified = state.photoVerified;

    return {
      id: req.user.sub,
      status: isVerified ? VerificationStatus.VERIFIED : 'not_verified',
      isVerified,
      photoVerified: state.photoVerified,
      soulIdVerified: state.soulIdVerified,
      phoneVerified: state.phoneVerified,
    };
  }
}
