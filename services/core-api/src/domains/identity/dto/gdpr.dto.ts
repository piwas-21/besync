/**
 * GDPR DTOs
 *
 * Request validation for GDPR compliance endpoints.
 */

import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { SOCIAL_NONCE_MAX_LENGTH, SocialProvider } from './social-login.dto';

/**
 * The three core answers are required (registration flow), except when the body answers ONLY
 * `analytics`: the opt-in toggle records that single type without touching the others.
 */
const requiredUnlessAnalyticsOnly = () => (o: RecordConsentDto) =>
  o.analytics === undefined ||
  o.privacyPolicy !== undefined ||
  o.termsOfService !== undefined ||
  o.dataProcessing !== undefined;

export class RecordConsentDto {
  @ApiPropertyOptional({
    description:
      'User accepts the Privacy Policy (required unless the body only answers analytics)',
  })
  @ValidateIf(requiredUnlessAnalyticsOnly())
  @IsBoolean()
  privacyPolicy?: boolean;

  @ApiPropertyOptional({ description: 'User accepts the Terms of Service' })
  @ValidateIf(requiredUnlessAnalyticsOnly())
  @IsBoolean()
  termsOfService?: boolean;

  @ApiPropertyOptional({ description: 'User consents to personal data processing' })
  @ValidateIf(requiredUnlessAnalyticsOnly())
  @IsBoolean()
  dataProcessing?: boolean;

  @ApiPropertyOptional({ description: 'User opts in to marketing emails' })
  @IsOptional()
  @IsBoolean()
  marketingEmails?: boolean;

  @ApiPropertyOptional({
    description: 'User opts in to anonymous product analytics (off by default)',
  })
  @ValidateIf((o: RecordConsentDto) => o.analytics !== undefined) // null is rejected, not skipped
  @IsBoolean()
  analytics?: boolean;

  @ApiPropertyOptional({
    description:
      'Version label of the policy/terms text the user saw (defaults to the current one)',
    example: '2026-11',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  version?: string;
}

/**
 * Proof of recent authentication for account deletion: the account password, OR (for accounts that
 * signed in with Google/Apple and have no password) a fresh ID token of the linked provider.
 */
export class DeleteAccountDto {
  @ApiPropertyOptional({ description: 'Your current password' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  password?: string;

  @ApiPropertyOptional({
    enum: SocialProvider,
    description: 'Provider of the fresh ID token (social-only accounts)',
  })
  @IsOptional()
  @IsEnum(SocialProvider)
  socialProvider?: SocialProvider;

  @ApiPropertyOptional({
    description:
      'ID token from a sign-in you JUST completed with the linked provider (max 5 minutes old)',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(8192)
  idToken?: string;

  @ApiPropertyOptional({
    description:
      'The single-use nonce from POST /auth/social/nonce (purpose "delete") that was handed to the provider for this sign-in',
  })
  @IsOptional()
  @IsString()
  @MaxLength(SOCIAL_NONCE_MAX_LENGTH)
  nonce?: string;
}
