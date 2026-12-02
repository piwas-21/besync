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

import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { cleanLikeText, MaxCodePoints } from '../../connection/dto/discovery.dto';
import {
  CANNABIS_PROFILE_VALUES,
  CAUSE_KEYS,
  DRINKING_PROFILE_VALUES,
  EDUCATION_LEVELS,
  EXERCISE_HABITS,
  HIDEABLE_FIELDS,
  INTEREST_KEYS,
  KIDS_PLANS,
  KIDS_STATUSES,
  LANGUAGE_CODES,
  LOOKING_FOR_KEYS,
  PROFILE_LIMITS,
  SMOKING_PROFILE_VALUES,
  STAR_SIGNS,
  VALUES_KEYS,
} from '../constants/profile-options';

type RawSource = { obj: Record<string, unknown>; key: string };

/** Single-line text: cleaned, whitespace collapsed; empty after cleaning means "clear" (null). */
export function cleanProfileText(value: unknown): unknown {
  if (value === undefined || value === null) return value;
  const cleaned = cleanLikeText(value);
  if (cleaned === undefined) return null;
  return typeof cleaned === 'string' ? cleaned.replace(/\s+/g, ' ') : cleaned;
}

/** List of keys: strings are trimmed (and optionally lowercased); `null` and `[]` both clear. */
export function cleanKeyList(value: unknown, lowercase: boolean): unknown {
  if (!Array.isArray(value)) return value;
  return value.map((item) => {
    if (typeof item !== 'string') return item;
    const trimmed = item.trim();
    return lowercase ? trimmed.toLowerCase() : trimmed;
  });
}

const RawText = () =>
  Transform(({ obj, key }: RawSource) => cleanProfileText(obj[key]), { toClassOnly: true });
const RawKeys = (lowercase: boolean) =>
  Transform(({ obj, key }: RawSource) => cleanKeyList(obj[key], lowercase), { toClassOnly: true });
const RawValue = () => Transform(({ obj, key }: RawSource) => obj[key], { toClassOnly: true });

export class ProfileDetailsDto {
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
