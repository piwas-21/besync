/**
 * Social Auth DTO
 * Validates tokens from Google OAuth and Apple Sign-In flows
 *
 * Quality Gate: Google (4/5 competitors), Apple (3/5 competitors).
 * Both are industry standard for dating apps.
 */

import { IsString, IsEnum, IsOptional, IsNotEmpty, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export enum SocialProvider {
  GOOGLE = 'google',
  APPLE = 'apple',
}

/** What a social ID token is used for; a nonce is only good for the purpose it was issued for. */
export enum SocialPurpose {
  LOGIN = 'login',
  LINK = 'link',
  DELETE = 'delete',
}

/** Longest accepted nonce (the server issues 43 characters). */
export const SOCIAL_NONCE_MAX_LENGTH = 128;

export class SocialLoginDto {
  @ApiProperty({
    enum: SocialProvider,
    example: SocialProvider.GOOGLE,
    description: 'OAuth provider identifier',
  })
  @IsEnum(SocialProvider)
  provider!: SocialProvider;

  @ApiProperty({
    example: 'eyJhbGciOiJSUzI1NiIsInR5cCI6...',
    description: 'ID token from the OAuth provider',
  })
  @IsString()
  @IsNotEmpty()
  idToken!: string;

  @ApiPropertyOptional({
    example: 'John',
    description: 'Display name (from Apple — not always available)',
  })
  @IsOptional()
  @IsString()
  displayName?: string;

  @ApiPropertyOptional({
    description:
      'The single-use nonce from POST /auth/social/nonce that was handed to the provider for this sign-in. Optional until the server requires it (SOCIAL_NONCE_REQUIRED).',
  })
  @IsOptional()
  @IsString()
  @MaxLength(SOCIAL_NONCE_MAX_LENGTH)
  nonce?: string;
}

/** Body of POST /auth/social/nonce. */
export class SocialNonceDto {
  @ApiProperty({
    enum: SocialPurpose,
    example: SocialPurpose.LOGIN,
    description:
      'What the nonce is for: login (public), link or delete (needs the signed-in user, to whom it is bound)',
  })
  @IsEnum(SocialPurpose)
  purpose!: SocialPurpose;
}
