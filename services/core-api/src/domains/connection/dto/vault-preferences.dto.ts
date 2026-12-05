/**
 * BeSync Vault preference DTOs (physical, lifestyle, values)
 *
 * Parts of the dealbreakers structure assembled in vault.dto.ts.
 */

import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/** Upper bounds for free-form string arrays (keeps stored payloads small). */
export const MAX_VAULT_ARRAY_ITEMS = 20;
export const MAX_VAULT_ITEM_LENGTH = 100;

/**
 * Physical dealbreaker preferences
 */
export class PhysicalPreferencesDto {
  @ApiPropertyOptional({ description: 'Minimum age preference', example: 25 })
  @IsOptional()
  @IsInt()
  @Min(18)
  @Max(100)
  minAge?: number;

  @ApiPropertyOptional({ description: 'Maximum age preference', example: 35 })
  @IsOptional()
  @IsInt()
  @Min(18)
  @Max(100)
  maxAge?: number;

  @ApiPropertyOptional({ description: 'Minimum height in cm', example: 160 })
  @IsOptional()
  @IsInt()
  @Min(100)
  @Max(250)
  minHeight?: number;

  @ApiPropertyOptional({ description: 'Maximum height in cm', example: 190 })
  @IsOptional()
  @IsInt()
  @Min(100)
  @Max(250)
  maxHeight?: number;
}

/**
 * Lifestyle dealbreaker preferences
 */
export class LifestylePreferencesDto {
  @ApiPropertyOptional({ description: 'Accept smokers', example: false })
  @IsOptional()
  @IsBoolean()
  acceptSmokers?: boolean;

  @ApiPropertyOptional({ description: 'Accept drinkers', example: true })
  @IsOptional()
  @IsBoolean()
  acceptDrinkers?: boolean;

  @ApiPropertyOptional({ description: 'Accept people with children', example: true })
  @IsOptional()
  @IsBoolean()
  acceptWithChildren?: boolean;

  @ApiPropertyOptional({ description: 'Accept pet owners', example: true })
  @IsOptional()
  @IsBoolean()
  acceptPetOwners?: boolean;
}

/**
 * Values and relationship goal preferences
 */
export class ValuesPreferencesDto {
  @ApiPropertyOptional({
    description: 'Required relationship goals',
    example: ['LONG_TERM', 'LONG_TERM_PARTNER'],
    isArray: true,
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_VAULT_ARRAY_ITEMS)
  @IsString({ each: true })
  @MaxLength(MAX_VAULT_ITEM_LENGTH, { each: true })
  relationshipGoals?: string[];

  @ApiPropertyOptional({
    description: 'Required education levels',
    example: ['BACHELORS', 'MASTERS', 'PHD'],
    isArray: true,
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_VAULT_ARRAY_ITEMS)
  @IsString({ each: true })
  @MaxLength(MAX_VAULT_ITEM_LENGTH, { each: true })
  educationLevels?: string[];
}
