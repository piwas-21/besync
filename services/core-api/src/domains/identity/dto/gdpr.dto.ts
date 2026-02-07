/**
 * GDPR DTOs
 *
 * Request validation for GDPR compliance endpoints.
 */

import { IsBoolean, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RecordConsentDto {
  @ApiProperty({ description: 'User accepts the Privacy Policy' })
  @IsBoolean()
  privacyPolicy!: boolean;

  @ApiProperty({ description: 'User accepts the Terms of Service' })
  @IsBoolean()
  termsOfService!: boolean;

  @ApiProperty({ description: 'User consents to personal data processing' })
  @IsBoolean()
  dataProcessing!: boolean;

  @ApiPropertyOptional({ description: 'User opts in to marketing emails' })
  @IsOptional()
  @IsBoolean()
  marketingEmails?: boolean;
}

export class DataExportRequestDto {
  // No body required — user ID comes from JWT
}
