/**
 * Profile details v1 DTO (T-114): the non-sensitive details a user may add to the profile
 * with PATCH /profiles/me. Every field is optional.
 *
 * - `null` clears a scalar; `null` or `[]` clears a list. An absent key changes nothing.
 * - Text is trimmed, control/bidi/zero-width characters are dropped and whitespace collapsed.
 * - Lists are validated against the server taxonomies in `constants/profile-options.ts`.
 * - `religion` and `politics` are NOT here: they are special-category data (GDPR Art. 9) and are
 *   only written through PUT /profiles/me/sensitive/:field. Sending them to PATCH is a 400
 *   (the global ValidationPipe uses forbidNonWhitelisted).
 *
 * The global pipe runs with implicit conversion, which would turn `true` into 1 or an object
 * into "[object Object]". The transforms below therefore read the RAW value (`obj[key]`) so a
 * wrong type is rejected by the validators instead of being coerced.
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

export { cleanKeyList, cleanProfileText } from './profile-details.transforms';

export class ProfileDetailsDto extends ProfileListsDetailsDto {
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
