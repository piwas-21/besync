/**
 * BeSync Vault DTOs
 *
 * Data Transfer Objects for The Vault feature.
 * Follows DTO-First Alignment pattern for type-safe API contracts.
 */

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import {
  LifestylePreferencesDto,
  MAX_VAULT_ARRAY_ITEMS,
  MAX_VAULT_ITEM_LENGTH,
  PhysicalPreferencesDto,
  ValuesPreferencesDto,
} from './vault-preferences.dto';

export {
  LifestylePreferencesDto,
  MAX_VAULT_ARRAY_ITEMS,
  MAX_VAULT_ITEM_LENGTH,
  PhysicalPreferencesDto,
  ValuesPreferencesDto,
};

/**
 * Complete dealbreakers structure
 */
export class DealbreakersDto {
  @ApiPropertyOptional({ type: PhysicalPreferencesDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PhysicalPreferencesDto)
  physical?: PhysicalPreferencesDto;

  @ApiPropertyOptional({ type: LifestylePreferencesDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => LifestylePreferencesDto)
  lifestyle?: LifestylePreferencesDto;

  @ApiPropertyOptional({ type: ValuesPreferencesDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ValuesPreferencesDto)
  values?: ValuesPreferencesDto;
}

/**
 * Response DTO for vault operations
 */
export class VaultResponseDto {
  @ApiProperty({ description: 'Vault ID' })
  id!: string;

  @ApiProperty({ description: 'User ID' })
  userId!: string;

  @ApiProperty({
    description: 'Dealbreaker preferences',
    type: DealbreakersDto,
  })
  dealbreakers!: DealbreakersDto;

  @ApiProperty({
    description: 'When the values were copied into the filter settings (T-222)',
    nullable: true,
  })
  migratedToFiltersAt!: Date | null;

  @ApiProperty({ description: 'Created timestamp' })
  createdAt!: Date;

  @ApiProperty({ description: 'Last updated timestamp' })
  updatedAt!: Date;
}
