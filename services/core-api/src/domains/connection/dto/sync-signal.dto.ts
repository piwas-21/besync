/**
 * Sync Signal DTOs
 *
 * Data Transfer Objects for BeSync's enhanced Super Like feature.
 *
 * @module SyncSignalDTOs
 */

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsString,
  IsUUID,
  MinLength,
} from 'class-validator';

/**
 * DTO for sending a Sync Signal
 */
export class SendSignalDto {
  @ApiProperty({
    description: 'UUID of the user to send the signal to',
    example: 'a1b2c3d4-e5f6-g7h8-i9j0-k1l2m3n4o5p6',
  })
  @IsUUID()
  @IsNotEmpty()
  toUserId!: string;

  @ApiProperty({
    description: 'Mandatory "Why" message (min 10 characters)',
    example: 'I love your hiking photos! Where was that mountain trail?',
    minLength: 10,
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(10, { message: 'Message must be at least 10 characters' })
  message!: string;
}

/**
 * DTO for signal response
 */
export class SignalResponseDto {
  @ApiProperty({ description: 'Whether the signal was sent successfully' })
  success!: boolean;

  @ApiPropertyOptional({ description: 'ID of the created signal' })
  signalId?: string;

  @ApiPropertyOptional({ description: 'Error message if failed' })
  error?: string;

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
