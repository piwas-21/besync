/**
 * Voice Prompt DTOs
 *
 * Request/response types for voice prompt upload and management.
 *
 * @module Identity/Profile
 */

import { IsString, IsInt, Min, Max, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class VoiceUploadRequestDto {
  @ApiProperty({
    example: '123e4567-e89b-12d3-a456-426614174000',
    description: 'Profile prompt ID to attach voice to',
  })
  @IsUUID()
  promptId!: string;

  @ApiProperty({
    example: 15,
    description: 'Voice recording duration in seconds (1-30)',
  })
  @IsInt()
  @Min(1)
  @Max(30)
  duration!: number;
}

export class VoiceUploadResponseDto {
  @ApiProperty({ description: 'Presigned upload URL for R2' })
  uploadUrl!: string;

  @ApiProperty({ description: 'Public CDN URL for the voice file after upload' })
  voiceUrl!: string;

  @ApiProperty({ description: 'Object key in R2' })
  key!: string;

  @ApiProperty({ description: 'URL expiration in seconds' })
  expiresIn!: number;
}
