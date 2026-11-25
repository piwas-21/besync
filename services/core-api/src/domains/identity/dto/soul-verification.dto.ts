/**
 * Soul Verification DTOs
 *
 * Request/Response DTOs for Soul Verification endpoints.
 * Part of BeSync Trust-Grade verification system.
 *
 * @module SoulVerificationDto
 */

import { IsString, IsNotEmpty, IsOptional, IsEnum } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export enum VerificationLevel {
  BASIC = 'basic', // Selfie match only
  PREMIUM = 'premium', // Selfie + ID
}

/**
 * Initiate verification request
 */
export class InitiateVerificationDto {
  @ApiPropertyOptional({
    description: 'Verification level',
    enum: VerificationLevel,
    default: VerificationLevel.BASIC,
  })
  @IsOptional()
  @IsEnum(VerificationLevel)
  level?: VerificationLevel = VerificationLevel.BASIC;
}

/**
 * Response for initiate verification
 */
export class VerificationRequestResponseDto {
  @ApiProperty({ description: 'Verification request ID' })
  id!: string;

  @ApiProperty({ description: 'Current status' })
  status!: string;

  @ApiProperty({ description: 'Request expiration time' })
  expiresAt!: Date;

  @ApiProperty({ description: 'Human-readable message' })
  message!: string;
}

/**
 * Upload selfie request (multipart/form-data)
 */
export class UploadSelfieDto {
  @ApiProperty({ description: 'Verification request ID' })
  @IsString()
  @IsNotEmpty()
  requestId!: string;
}

/**
 * Verification result response
 */
export class VerificationResultDto {
  @ApiProperty({ description: 'Request ID' })
  id!: string;

  @ApiProperty({ description: 'Verification status' })
  status!: string;

  @ApiProperty({ description: 'Whether verification passed' })
  verified!: boolean;

  @ApiPropertyOptional({ description: 'Reason if verification failed' })
  reason?: string;

  @ApiPropertyOptional({ description: 'Badge awarded if verified' })
  badge?: string;
}

/**
 * Verification status response
 */
export class VerificationStatusDto {
  @ApiProperty({ description: 'Request ID' })
  id!: string;

  @ApiProperty({ description: 'Current status' })
  status!: string;

  @ApiProperty({ description: 'Whether user is verified' })
  isVerified!: boolean;

  @ApiProperty({ description: 'Selfie verification done (photo matches the profile)' })
  photoVerified!: boolean;

  @ApiProperty({ description: 'Soul ID verified' })
  soulIdVerified!: boolean;

  @ApiProperty({ description: 'Phone number verified' })
  phoneVerified!: boolean;

  @ApiPropertyOptional({ description: 'Verification level' })
  level?: VerificationLevel;

  @ApiPropertyOptional({ description: 'When verification expires' })
  verifiedUntil?: Date;
}
