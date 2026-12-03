/**
 * Sync Signal response DTOs (send, accept, remaining)
 *
 * @module SyncSignalDTOs
 */

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { OpeningContext } from '../services/like-opening-context';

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
