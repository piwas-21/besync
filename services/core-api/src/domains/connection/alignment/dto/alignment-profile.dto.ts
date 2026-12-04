/**
 * Alignment request DTOs (profile data and the calculate request)
 *
 * TypeScript DTOs matching Python ai-service models for alignment scoring.
 */

import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsBoolean,
  Min,
  Max,
  ValidateNested,
  IsDateString,
} from 'class-validator';
import { Type } from 'class-transformer';

/**
 * Dating mode enum matching Prisma schema
 */
export enum DatingMode {
  LONG_TERM_PARTNER = 'LONG_TERM_PARTNER',
  LONG_TERM = 'LONG_TERM',
  OPEN_TO_EITHER = 'OPEN_TO_EITHER',
  SHORT_TERM = 'SHORT_TERM',
  CASUAL = 'CASUAL',
  FIGURING_OUT = 'FIGURING_OUT',
}

/**
 * Profile data for alignment calculation
 */
export class ProfileDataDto {
  @IsString()
  id!: string;

  @IsString()
  user_id!: string;

  @IsString()
  display_name!: string;

  @IsNumber()
  @Min(18)
  age!: number;

  @IsOptional()
  @IsString()
  gender?: string;

  @IsOptional()
  @IsString()
  bio?: string;

  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @IsOptional()
  @IsEnum(DatingMode)
  dating_mode?: DatingMode = DatingMode.OPEN_TO_EITHER;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10)
  karma_score?: number = 5.0;

  @IsOptional()
  @IsBoolean()
  email_verified?: boolean = false;

  @IsOptional()
  @IsBoolean()
  photo_verified?: boolean = false;

  @IsOptional()
  @IsDateString()
  last_active?: string;
}

/**
 * Request to calculate alignment between two profiles
 */
export class CalculateAlignmentDto {
  @ValidateNested()
  @Type(() => ProfileDataDto)
  profile_a!: ProfileDataDto;

  @ValidateNested()
  @Type(() => ProfileDataDto)
  profile_b!: ProfileDataDto;
}
