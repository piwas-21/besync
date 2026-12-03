/**
 * Alignment response DTOs (factors, score, mutual)
 */

import {
  IsBoolean,
  IsDateString,
  IsNumber,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

/**
 * Alignment factors breakdown (response)
 */
export class AlignmentFactorsDto {
  @IsNumber()
  @Min(0)
  @Max(1)
  dating_mode!: number;

  @IsNumber()
  @Min(0)
  @Max(1)
  location!: number;

  @IsNumber()
  @Min(0)
  @Max(1)
  interests!: number;

  @IsNumber()
  @Min(0)
  @Max(1)
  karma!: number;

  @IsNumber()
  @Min(0)
  @Max(1)
  activity!: number;

  @IsNumber()
  @Min(0)
  @Max(1)
  verification!: number;
}

/**
 * Alignment score response
 */
export class AlignmentScoreDto {
  @IsString()
  profile_a_id!: string;

  @IsString()
  profile_b_id!: string;

  @IsNumber()
  @Min(0)
  @Max(1)
  overall_score!: number;

  @ValidateNested()
  @Type(() => AlignmentFactorsDto)
  factors!: AlignmentFactorsDto;

  @IsString()
  compatibility_level!: string;

  @IsDateString()
  calculated_at!: string;
}

/**
 * Mutual alignment response
 */
export class MutualAlignmentDto {
  @IsString()
  profile_a_id!: string;

  @IsString()
  profile_b_id!: string;

  @IsNumber()
  @Min(0)
  @Max(1)
  mutual_score!: number;

  @IsString()
  compatibility_level!: string;

  @IsBoolean()
  is_strong_match!: boolean;

  @ValidateNested()
  @Type(() => AlignmentFactorsDto)
  factors!: AlignmentFactorsDto;
}
