/**
 * Values, causes and hidden fields of the profile details v1 DTO (T-114, T-219). See
 * profile-details.dto.ts for the rules that apply to every field.
 *
 * @module Identity/Profile
 */

import { ArrayMaxSize, ArrayUnique, IsArray, IsIn, IsOptional } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  CAUSE_KEYS,
  HIDEABLE_FIELDS,
  PROFILE_LIMITS,
  VALUES_KEYS,
} from '../constants/profile-options';
import { ProfileListsDetailsDto } from './profile-details-lists.dto';
import { RawKeys } from './profile-details.transforms';

export class ProfileValuesDetailsDto extends ProfileListsDetailsDto {
  @ApiPropertyOptional({
    type: [String],
    nullable: true,
    example: ['kindness', 'honesty'],
    description: `Qualities I value, keys from GET /profiles/options (max ${PROFILE_LIMITS.values}, unique). null or [] clears.`,
  })
  @RawKeys(false)
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(PROFILE_LIMITS.values)
  @ArrayUnique()
  @IsIn(VALUES_KEYS, { each: true })
  values?: string[] | null;

  @ApiPropertyOptional({
    type: [String],
    nullable: true,
    example: ['environment'],
    description: `Causes I care about, keys from GET /profiles/options (max ${PROFILE_LIMITS.causes}, unique). null or [] clears.`,
  })
  @RawKeys(false)
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(PROFILE_LIMITS.causes)
  @ArrayUnique()
  @IsIn(CAUSE_KEYS, { each: true })
  causes?: string[] | null;

  @ApiPropertyOptional({
    type: [String],
    example: ['cannabis', 'starSign'],
    description:
      'Detail fields hidden from other users (T-219). The whole list is replaced; [] shows everything. Religion and politics also need their own visible flag.',
  })
  @RawKeys(false)
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(HIDEABLE_FIELDS.length)
  @ArrayUnique()
  @IsIn(HIDEABLE_FIELDS, { each: true })
  hiddenFields?: string[];
}
