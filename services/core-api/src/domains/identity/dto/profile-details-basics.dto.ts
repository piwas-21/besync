/**
 * Height, job title and home city of the profile details v1 DTO (T-114). See profile-details.dto.ts for the rules that
 * apply to every field (null clears, raw-value transforms, taxonomy validation).
 *
 * @module Identity/Profile
 */

import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { MaxCodePoints } from '../../connection/dto/discovery.dto';
import { PROFILE_LIMITS } from '../constants/profile-options';
import { RawText, RawValue } from './profile-details.transforms';

export class ProfileBasicsDetailsDto {
  @ApiPropertyOptional({
    example: 178,
    nullable: true,
    description: `Height in cm (${PROFILE_LIMITS.heightCm.min}-${PROFILE_LIMITS.heightCm.max}). null clears.`,
  })
  @RawValue()
  @IsOptional()
  @IsInt({ message: 'heightCm must be a whole number' })
  @Min(PROFILE_LIMITS.heightCm.min, {
    message: `heightCm must be between ${PROFILE_LIMITS.heightCm.min} and ${PROFILE_LIMITS.heightCm.max}`,
  })
  @Max(PROFILE_LIMITS.heightCm.max, {
    message: `heightCm must be between ${PROFILE_LIMITS.heightCm.min} and ${PROFILE_LIMITS.heightCm.max}`,
  })
  heightCm?: number | null;

  @ApiPropertyOptional({
    example: 'Product designer',
    nullable: true,
    maxLength: PROFILE_LIMITS.jobTitle,
    description: 'Job title. null or empty clears.',
  })
  @RawText()
  @IsOptional()
  @IsString()
  @MaxCodePoints(PROFILE_LIMITS.jobTitle)
  jobTitle?: string | null;

  @ApiPropertyOptional({
    example: 'Utrecht',
    nullable: true,
    maxLength: PROFILE_LIMITS.homeCity,
    description: 'Home town or city (free text, no coordinates). null or empty clears.',
  })
  @RawText()
  @IsOptional()
  @IsString()
  @MaxCodePoints(PROFILE_LIMITS.homeCity)
  homeCity?: string | null;
}
