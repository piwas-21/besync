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
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiResponse, ApiConsumes, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import {
  SoulVerificationService,
  VerificationStatus,
} from '../services/soul-verification.service';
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
    @Body() dto: InitiateVerificationDto,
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
   * Selfie is compared against profile photos.
   * Image is deleted after processing (GDPR compliant).
   */
  @Post('upload-selfie')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor('selfie'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Upload verification selfie',
    description:
      'Upload live selfie for face comparison. Image deleted after verification (GDPR compliant).',
  })
  @ApiResponse({
    status: 200,
    description: 'Verification result',
    type: VerificationResultDto,
  })
  async uploadSelfie(
    @Request() req: { user: { sub: string } },
    @Body() dto: UploadSelfieDto,
    @UploadedFile() file: Express.Multer.File,
  ): Promise<VerificationResultDto> {
    if (!file) {
      throw new BadRequestException('Selfie image is required');
    }

    // Validate request exists and not expired
    const request = await this.verificationService.getVerificationStatus(dto.requestId);
    if (!request) {
      throw new BadRequestException('Invalid verification request');
    }
    if (request.status === VerificationStatus.EXPIRED) {
      throw new BadRequestException('Verification request expired. Please start again.');
    }

    // TODO: Get user's primary profile photo URL from ProfileService
    const profilePhotoUrl = `https://storage.besync.app/photos/${req.user.sub}/primary.jpg`;

    // Compare faces
    const result = await this.verificationService.compareFaces(file.buffer, profilePhotoUrl);

    // Update verification status
    if (result.status === VerificationStatus.VERIFIED) {
      const faceVector = await this.verificationService.generateFaceVector(result);
      await this.verificationService.updateVerificationStatus(
        dto.requestId,
        VerificationStatus.VERIFIED,
        faceVector,
      );
    } else {
      await this.verificationService.updateVerificationStatus(dto.requestId, result.status);
    }

    // Note: file.buffer is NOT stored - GDPR compliant
    // Only the faceVector (hash) is persisted

    return {
      id: dto.requestId,
      status: result.status,
      verified: result.status === VerificationStatus.VERIFIED,
      reason: result.reason,
      badge: result.status === VerificationStatus.VERIFIED ? '🔮 Soul Verified' : undefined,
    };
  }

  /**
   * Get verification status
   */
  @Get('status')
  @ApiOperation({
    summary: 'Get verification status',
    description: 'Check if current user is Soul Verified.',
  })
  @ApiResponse({
    status: 200,
    description: 'Verification status',
    type: VerificationStatusDto,
  })
  async getStatus(@Request() req: { user: { sub: string } }): Promise<VerificationStatusDto> {
    // TODO: Fetch from database based on user ID
    // For now, return placeholder
    return {
      id: req.user.sub,
      status: 'not_verified',
      isVerified: false,
    };
  }
}
