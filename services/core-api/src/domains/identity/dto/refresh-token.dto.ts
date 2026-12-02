/**
 * Refresh / logout DTOs
 *
 * @module Identity/DTO
 */

import { IsOptional, IsString, Length } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** Opaque refresh tokens are 32 random bytes, base64url (43 characters). */
const REFRESH_TOKEN_MIN = 20;
const REFRESH_TOKEN_MAX = 200;

export class RefreshTokenDto {
  @ApiProperty({ description: 'Opaque refresh token from login / register / a previous refresh' })
  @IsString()
  @Length(REFRESH_TOKEN_MIN, REFRESH_TOKEN_MAX)
  refreshToken!: string;
}

export class LogoutDto {
  @ApiPropertyOptional({
    description: 'Refresh token of this device; revoked together with its family',
  })
  @IsOptional()
  @IsString()
  @Length(REFRESH_TOKEN_MIN, REFRESH_TOKEN_MAX)
  refreshToken?: string;
}
