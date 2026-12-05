/**
 * Received Sync Signal DTO
 *
 * @module SyncSignalDTOs
 */

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { OpeningItem } from '../services/like-opening-context';
import { SIGNAL_TARGET_TYPES, type SignalTargetType } from './sync-signal-target.dto';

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
