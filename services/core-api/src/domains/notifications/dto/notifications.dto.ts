/**
 * Notifications DTOs
 * Validation for device-token registration and notification preferences.
 */

import { IsBoolean, IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** Expo push token: ExponentPushToken[xxxx] or ExpoPushToken[xxxx] (same shape the Expo SDK accepts). */
export const EXPO_PUSH_TOKEN_REGEX = /^(Exponent|Expo)PushToken\[[^\]\s]+\]$/;

export const DEVICE_PLATFORMS = ['ios', 'android'] as const;
export type DevicePlatform = (typeof DEVICE_PLATFORMS)[number];

export class UnregisterDeviceDto {
  @ApiProperty({ example: 'ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]' })
  @IsString()
  @MaxLength(255)
  @Matches(EXPO_PUSH_TOKEN_REGEX, { message: 'token must be an Expo push token' })
  token!: string;
}

/**
 * `:token` path param of the deprecated DELETE alias: same field, same decorators as the body DTO.
 * (Fastify rejects a path param longer than its maxParamLength with 414 before this runs.)
 */
export class DeviceTokenParamDto extends UnregisterDeviceDto {}

export class RegisterDeviceDto extends UnregisterDeviceDto {
  @ApiProperty({ enum: DEVICE_PLATFORMS })
  @IsIn(DEVICE_PLATFORMS)
  platform!: DevicePlatform;
}

export class UpdateNotificationPreferencesDto {
  // @Transform keeps the raw value: the global pipe's implicit conversion would
  // otherwise turn any string (even "false") into `true` before @IsBoolean runs.
  @ApiPropertyOptional({ description: 'Push when you get a new match' })
  @IsOptional()
  @Transform(({ obj, key }) => obj[key])
  @IsBoolean()
  newMatch?: boolean;

  @ApiPropertyOptional({ description: 'Push when you get a new message' })
  @IsOptional()
  @Transform(({ obj, key }) => obj[key])
  @IsBoolean()
  newMessage?: boolean;
}

export interface NotificationPreferencesResponse {
  newMatch: boolean;
  newMessage: boolean;
}
