/**
 * Discovery DTO
 * Validation for discovery feed actions (like, pass)
 */

import {
  IsString,
  IsNotEmpty,
  IsUUID,
  IsIn,
  IsOptional,
  MinLength,
  MaxLength,
  ValidateIf,
  IsDefined,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';

export const LIKE_TARGET_TYPES = ['photo', 'prompt', 'voice'] as const;
export type LikeTargetType = (typeof LIKE_TARGET_TYPES)[number];
export const MAX_LIKE_NOTE_LENGTH = 300;

/** Trim and drop control characters (newline and tab stay) before length checks. */
export function cleanLikeText(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  return Array.from(value)
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code === 9 || code === 10 || (code >= 32 && code !== 127);
    })
    .join('')
    .trim();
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
  @MaxLength(MAX_LIKE_NOTE_LENGTH)
  note?: string;

  @ApiPropertyOptional({
    description: 'Note only the liker can read back (1-300 chars)',
    maxLength: 300,
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => cleanLikeText(value))
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_LIKE_NOTE_LENGTH)
  privateNote?: string;
}

export class PassProfileDto {
  @ApiProperty({
    example: '550e8400-e29b-41d4-a716-446655440000',
    description: 'ID of the user to pass on',
  })
  @IsString()
  @IsNotEmpty()
  toUserId!: string;
}
