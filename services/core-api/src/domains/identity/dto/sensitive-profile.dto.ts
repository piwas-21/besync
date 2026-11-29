/**
 * Sensitive profile fields DTO (T-114): religion and political views are special-category data
 * (GDPR Art. 9). They are written only here, with explicit consent, never through PATCH /profiles/me.
 *
 * `consent` must be the boolean `true` (no coercion of "true", 1 or "yes"). The raw JSON value is
 * read because the global pipe's implicit conversion would turn the string "false" into true.
 *
 * @module Identity/Profile
 */

import { Equals, IsBoolean, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';

type RawSource = { obj: Record<string, unknown>; key: string };
const RawValue = () => Transform(({ obj, key }: RawSource) => obj[key], { toClassOnly: true });

export class SetSensitiveProfileFieldDto {
  @ApiProperty({
    example: true,
    description:
      'Explicit consent to store this special-category data. Must be literally true; recorded in the consent history.',
  })
  @RawValue()
  @Equals(true, { message: 'consent must be true to store this field' })
  consent!: boolean;

  @ApiProperty({
    example: 'AGNOSTIC',
    description:
      'Religion (religion) or political view (politics) key from GET /profiles/options. PREFER_NOT_TO_SAY is stored but never shown.',
  })
  @RawValue()
  @IsString()
  value!: string;

  @ApiPropertyOptional({
    default: false,
    description:
      'Show the value on the public profile (default false). Ignored for PREFER_NOT_TO_SAY.',
  })
  @RawValue()
  @IsOptional()
  @IsBoolean()
  visible?: boolean;
}

export interface SensitiveFieldResult {
  field: string;
  value: string;
  visible: boolean;
  consentedAt: Date;
}
