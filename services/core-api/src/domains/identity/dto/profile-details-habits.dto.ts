/**
 * Education, lifestyle, kids and star sign of the profile details v1 DTO (T-114). See profile-details.dto.ts for the rules that
 * apply to every field (null clears, raw-value transforms, taxonomy validation).
 *
 * @module Identity/Profile
 */

import { IsIn, IsOptional } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  CANNABIS_PROFILE_VALUES,
  DRINKING_PROFILE_VALUES,
  EDUCATION_LEVELS,
  EXERCISE_HABITS,
  KIDS_PLANS,
  KIDS_STATUSES,
  SMOKING_PROFILE_VALUES,
  STAR_SIGNS,
} from '../constants/profile-options';
import { ProfileBasicsDetailsDto } from './profile-details-basics.dto';
import { RawValue } from './profile-details.transforms';

export class ProfileHabitsDetailsDto extends ProfileBasicsDetailsDto {
  @ApiPropertyOptional({ enum: EDUCATION_LEVELS, nullable: true })
  @RawValue()
  @IsOptional()
  @IsIn(EDUCATION_LEVELS)
  educationLevel?: (typeof EDUCATION_LEVELS)[number] | null;

  @ApiPropertyOptional({ enum: EXERCISE_HABITS, nullable: true })
  @RawValue()
  @IsOptional()
  @IsIn(EXERCISE_HABITS)
  exercise?: (typeof EXERCISE_HABITS)[number] | null;

  @ApiPropertyOptional({ enum: DRINKING_PROFILE_VALUES, nullable: true })
  @RawValue()
  @IsOptional()
  @IsIn(DRINKING_PROFILE_VALUES)
  drinking?: (typeof DRINKING_PROFILE_VALUES)[number] | null;

  @ApiPropertyOptional({ enum: SMOKING_PROFILE_VALUES, nullable: true })
  @RawValue()
  @IsOptional()
  @IsIn(SMOKING_PROFILE_VALUES)
  smoking?: (typeof SMOKING_PROFILE_VALUES)[number] | null;

  @ApiPropertyOptional({ enum: CANNABIS_PROFILE_VALUES, nullable: true })
  @RawValue()
  @IsOptional()
  @IsIn(CANNABIS_PROFILE_VALUES)
  cannabis?: (typeof CANNABIS_PROFILE_VALUES)[number] | null;

  @ApiPropertyOptional({ enum: KIDS_STATUSES, nullable: true })
  @RawValue()
  @IsOptional()
  @IsIn(KIDS_STATUSES)
  kidsHas?: (typeof KIDS_STATUSES)[number] | null;

  @ApiPropertyOptional({ enum: KIDS_PLANS, nullable: true })
  @RawValue()
  @IsOptional()
  @IsIn(KIDS_PLANS)
  kidsWants?: (typeof KIDS_PLANS)[number] | null;

  @ApiPropertyOptional({ enum: STAR_SIGNS, nullable: true })
  @RawValue()
  @IsOptional()
  @IsIn(STAR_SIGNS)
  starSign?: (typeof STAR_SIGNS)[number] | null;
}
