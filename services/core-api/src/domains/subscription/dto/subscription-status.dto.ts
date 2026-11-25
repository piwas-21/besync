/**
 * Subscription API response shapes.
 */

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class SubscriptionLimitsDto {
  @ApiProperty({ description: 'Sync Signals the user can send per day' })
  syncSignalsPerDay!: number;

  @ApiProperty({ description: 'Discovery daily picks' })
  dailyPicks!: number;
}

export class SubscriptionStatusDto {
  @ApiProperty({ description: 'Paid tier with an unexpired subscription' })
  isPremium!: boolean;

  @ApiProperty({ example: 'FREE', description: 'Effective tier (FREE when not premium and not paused)' })
  tier!: string;

  @ApiProperty({ type: String, format: 'date-time', nullable: true, description: 'Premium end; null when free or paused' })
  expiresAt!: Date | null;

  @ApiProperty({ enum: ['APP_STORE', 'PLAY_STORE'], nullable: true })
  store!: 'APP_STORE' | 'PLAY_STORE' | null;

  @ApiProperty({ description: 'Premium is paused (Flex pause); days are kept' })
  isFrozen!: boolean;

  @ApiProperty({ type: Number, nullable: true, description: 'Days left: while premium or paused; null otherwise' })
  remainingDays!: number | null;

  @ApiProperty({ description: 'Pauses the user can still use' })
  freezesLeft!: number;

  @ApiProperty({ description: 'Passes never auto-renew', example: false })
  autoRenew!: false;

  @ApiProperty({ type: SubscriptionLimitsDto })
  limits!: SubscriptionLimitsDto;
}

export class RevenueCatWebhookResultDto {
  @ApiProperty({ enum: ['processed', 'duplicate', 'ignored'] })
  status!: 'processed' | 'duplicate' | 'ignored';

  @ApiPropertyOptional()
  reason?: string;
}
