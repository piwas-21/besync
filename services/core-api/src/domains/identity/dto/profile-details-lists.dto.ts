/**
 * Languages, interests and what the user is looking for of the profile details v1 DTO (T-114). See profile-details.dto.ts for the rules that
 * apply to every field (null clears, raw-value transforms, taxonomy validation).
 *
 * @module Identity/Profile
 */

import { ArrayMaxSize, ArrayUnique, IsArray, IsIn, IsOptional } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  INTEREST_KEYS,
  LANGUAGE_CODES,
  LOOKING_FOR_KEYS,
  PROFILE_LIMITS,
} from '../constants/profile-options';
import { ProfileHabitsDetailsDto } from './profile-details-habits.dto';
import { RawKeys, RawValue } from './profile-details.transforms';

export class ProfileListsDetailsDto extends ProfileHabitsDetailsDto {
  @ApiPropertyOptional({
    type: [String],
    nullable: true,
    example: ['nl', 'en'],
    description: `ISO 639-1 codes from GET /profiles/options (max ${PROFILE_LIMITS.languages}, unique, case-insensitive). null or [] clears.`,
  })
  @RawKeys(true)
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(PROFILE_LIMITS.languages)
  @ArrayUnique()
  @IsIn(LANGUAGE_CODES, { each: true })
  languages?: string[] | null;

  @ApiPropertyOptional({
    type: [String],
    nullable: true,
    example: ['hiking', 'cooking'],
    description: `Interest keys from GET /profiles/options (max ${PROFILE_LIMITS.interests}, unique). null or [] clears.`,
  })
  @RawKeys(false)
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(PROFILE_LIMITS.interests)
  @ArrayUnique()
  @IsIn(INTEREST_KEYS, { each: true })
  interests?: string[] | null;

  @ApiPropertyOptional({
    type: [String],
    nullable: true,
    example: ['kindness', 'humour'],
    description: `Quality keys from GET /profiles/options (max ${PROFILE_LIMITS.lookingFor}, unique). null or [] clears.`,
  })
  @RawKeys(false)
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(PROFILE_LIMITS.lookingFor)
  @ArrayUnique()
  @IsIn(LOOKING_FOR_KEYS, { each: true })
  lookingFor?: string[] | null;

  @ApiPropertyOptional({
    example: 'hiking',
    nullable: true,
    description:
      'One of the interests on this profile (checked against the stored list when saving). null clears; it is also cleared when that interest is removed.',
  })
  @RawValue()
  @IsOptional()
  @IsIn(INTEREST_KEYS)
  favoriteInterest?: string | null;
}
