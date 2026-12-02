/**
 * Sync Signal DTOs
 *
 * Data Transfer Objects for BeSync's enhanced Super Like feature.
 *
 * @module SyncSignalDTOs
 */

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsDefined,
  IsIn,
  IsNotEmpty,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import type { OpeningContext, OpeningItem } from '../services/like-opening-context';

/** Longest "Why" message a signal may carry (after trimming). */
export const MAX_SIGNAL_MESSAGE_LENGTH = 500;
/** Shortest "Why" message a signal may carry (after trimming). */
export const MIN_SIGNAL_MESSAGE_LENGTH = 10;

/** What a signal can point at (T-214): the liked photo or prompt. */
export const SIGNAL_TARGET_TYPES = ['photo', 'prompt'] as const;
export type SignalTargetType = (typeof SIGNAL_TARGET_TYPES)[number];

/**
 * DTO for sending a Sync Signal
 */
export class SendSignalDto {
  @ApiProperty({
    description: 'UUID of the user to send the signal to',
    example: 'a1b2c3d4-e5f6-g7h8-i9j0-k1l2m3n4o5p6',
  })
  // Canonical lowercase: an uppercase UUID is the same user in Postgres, so it must
  // not be able to slip past the self-signal check or the per-user locks.
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.toLowerCase() : value
  )
  @IsUUID()
  @IsNotEmpty()
  toUserId!: string;

  @ApiProperty({
    description: 'Mandatory "Why" message (10-500 characters, trimmed)',
    example: 'I love your hiking photos! Where was that mountain trail?',
    minLength: MIN_SIGNAL_MESSAGE_LENGTH,
    maxLength: MAX_SIGNAL_MESSAGE_LENGTH,
  })
  // Trim first so whitespace-only and padded messages are judged on their real content.
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Message must not be empty' })
  @MinLength(MIN_SIGNAL_MESSAGE_LENGTH, {
    message: `Message must be at least ${MIN_SIGNAL_MESSAGE_LENGTH} characters`,
  })
  @MaxLength(MAX_SIGNAL_MESSAGE_LENGTH, {
    message: `Message must be at most ${MAX_SIGNAL_MESSAGE_LENGTH} characters`,
  })
  message!: string;

  @ApiPropertyOptional({
    enum: SIGNAL_TARGET_TYPES,
    description:
      'The photo or prompt the signal was sent from. Omit for a whole-profile signal. Required when targetId is sent.',
  })
  @ValidateIf((o: SendSignalDto) => o.targetType !== undefined || o.targetId !== undefined)
  @IsDefined({ message: 'targetType is required when targetId is sent' })
  @IsIn(SIGNAL_TARGET_TYPES)
  targetType?: SignalTargetType;

  @ApiPropertyOptional({
    description: 'UUID of the photo or prompt. Must belong to the receiver.',
  })
  @ValidateIf((o: SendSignalDto) => o.targetType !== undefined || o.targetId !== undefined)
  @IsDefined({ message: 'targetId is required when targetType is sent' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.toLowerCase() : value
  )
  @IsUUID()
  targetId?: string;
}

/**
 * DTO for signal response
 */
export class SignalResponseDto {
  @ApiProperty({ description: 'Always true: failures are HTTP errors (400/403/404/409/429)' })
  success!: boolean;

  @ApiProperty({ description: 'ID of the created signal' })
  signalId!: string;

  @ApiPropertyOptional({ description: 'Remaining signals for today' })
  remainingToday?: number;
}

/**
 * DTO for received signal
 */
export class ReceivedSignalDto {
  @ApiProperty({ description: 'Signal ID' })
  id!: string;

  @ApiProperty({ description: 'Sender user ID' })
  fromUserId!: string;

  @ApiProperty({ description: 'The "Why" message' })
  message!: string;

  @ApiProperty({ description: 'When the signal was sent' })
  createdAt!: Date;

  @ApiPropertyOptional({ description: 'Sender display name' })
  senderName?: string;

  @ApiPropertyOptional({ description: 'Sender primary photo URL' })
  senderPhoto?: string;

  @ApiProperty({
    enum: SIGNAL_TARGET_TYPES,
    nullable: true,
    description: 'What the sender reacted to; null for a whole-profile signal',
  })
  targetType!: SignalTargetType | null;

  @ApiProperty({ nullable: true, description: 'ID of the photo or prompt; null when none' })
  targetId!: string | null;

  @ApiPropertyOptional({
    description:
      'The photo or prompt itself, only when it still exists and belongs to the receiver: ' +
      '{ type: "photo", url } or { type: "prompt", question, answer } (or voice: { type, question })',
    type: 'object',
    additionalProperties: true,
  })
  item?: OpeningItem;
}

/**
 * DTO for the accept response (T-225)
 */
export class AcceptSignalResponseDto {
  @ApiProperty({ description: 'Always true: failures are HTTP errors (403/404/409)' })
  success!: boolean;

  @ApiProperty({ description: 'The ACTIVE match (new, or the existing one on a repeat)' })
  matchId!: string;

  @ApiProperty({ description: 'The conversation of that match' })
  conversationId!: string;

  @ApiPropertyOptional({
    description:
      'The signal as the pair opening context: { fromUserId, note, target, item?, source: "signal" }',
    type: 'object',
    additionalProperties: true,
  })
  openingContext?: OpeningContext;
}

/**
 * DTO for remaining signals status
 */
export class RemainingSignalsDto {
  @ApiProperty({ description: 'Number of signals remaining today' })
  remaining!: number;

  @ApiProperty({ description: 'Daily limit based on subscription' })
  dailyLimit!: number;

  @ApiProperty({ description: 'Whether user is premium' })
  isPremium!: boolean;
}
