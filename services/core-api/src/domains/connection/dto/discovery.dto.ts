/**
 * Discovery DTO
 * Validation for discovery feed actions (like, pass)
 */

import {
  IsString,
  IsUUID,
  IsIn,
  IsOptional,
  MinLength,
  ValidateBy,
  ValidationArguments,
  ValidationOptions,
  ValidateIf,
  IsDefined,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';

export const LIKE_TARGET_TYPES = ['photo', 'prompt', 'voice'] as const;
export type LikeTargetType = (typeof LIKE_TARGET_TYPES)[number];
export const MAX_LIKE_NOTE_LENGTH = 300;

/** Characters never kept in a note: control (except tab/newline), bidi, zero-width. */
const UNWANTED_NOTE_CHARS = /[\p{Cc}\u200B-\u200D\u2060\uFEFF\u202A-\u202E\u2066-\u2069]/gu;

/**
 * Clean a note: U+2028/2029 become newlines, control, bidi and zero-width characters are
 * dropped (tab and newline stay), then trim. Empty after cleaning means "absent".
 */
export function cleanLikeText(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const cleaned = value
    .replace(/[\u2028\u2029]/g, '\n')
    .replace(UNWANTED_NOTE_CHARS, (ch) => (ch === '\t' || ch === '\n' ? ch : ''))
    .trim();
  return cleaned.length === 0 ? undefined : cleaned;
}

/** Length in code points (what Postgres VARCHAR(n) counts), not UTF-16 units. */
export function MaxCodePoints(max: number, options?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'maxCodePoints',
      constraints: [max],
      validator: {
        validate: (value: unknown) => typeof value === 'string' && Array.from(value).length <= max,
        defaultMessage: (args?: ValidationArguments) =>
          `${args?.property ?? 'value'} must be at most ${max} characters`,
      },
    },
    options
  );
}

export class LikeProfileDto {
  @ApiProperty({
    example: '550e8400-e29b-41d4-a716-446655440000',
    description: 'ID of the user to like',
  })
  // Canonical lowercase: an uppercase UUID is the same user in Postgres.
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.toLowerCase() : value
  )
  @IsUUID()
  toUserId!: string;

  @ApiPropertyOptional({
    enum: LIKE_TARGET_TYPES,
    description: 'What was liked. Omit for a whole-profile like. Required when targetId is sent.',
  })
  @ValidateIf((o: LikeProfileDto) => o.targetType !== undefined || o.targetId !== undefined)
  @IsDefined({ message: 'targetType is required when targetId is sent' })
  @IsIn(LIKE_TARGET_TYPES)
  targetType?: LikeTargetType;

  @ApiPropertyOptional({
    description:
      'UUID of the photo / prompt (a prompt with a voice answer for voice). Must belong to the liked user.',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.toLowerCase() : value
  )
  @IsUUID()
  targetId?: string;

  @ApiPropertyOptional({ description: 'Note the receiver sees (1-300 chars)', maxLength: 300 })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => cleanLikeText(value))
  @IsString()
  @MinLength(1)
  @MaxCodePoints(MAX_LIKE_NOTE_LENGTH)
  note?: string;

  @ApiPropertyOptional({
    description: 'Note only the liker can read back (1-300 chars)',
    maxLength: 300,
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => cleanLikeText(value))
  @IsString()
  @MinLength(1)
  @MaxCodePoints(MAX_LIKE_NOTE_LENGTH)
  privateNote?: string;
}

export class PassProfileDto {
  @ApiProperty({
    example: '550e8400-e29b-41d4-a716-446655440000',
    description: 'ID of the user to pass on',
  })
  // Same canonical form as LikeProfileDto: the stored undo record holds a real user id only.
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.toLowerCase() : value
  )
  @IsUUID()
  toUserId!: string;
}
