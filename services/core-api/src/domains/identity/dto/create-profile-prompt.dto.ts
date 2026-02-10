/**
 * Create Profile Prompt DTO
 *
 * Validates prompt answer creation requests
 *
 * @module Identity/Prompts
 */

import {
  IsString,
  IsUUID,
  IsInt,
  Min,
  Max,
  MinLength,
  MaxLength,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateProfilePromptDto {
  @ApiProperty({
    description: 'Prompt ID to answer',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsUUID()
  promptId!: string;

  @ApiProperty({
    description: 'Your answer to the prompt (5-300 characters)',
    example: 'Exploring hidden bookshops and finding first editions',
    minLength: 5,
    maxLength: 300,
  })
  @IsString()
  @MinLength(5, { message: 'Answer must be at least 5 characters' })
  @MaxLength(300, { message: 'Answer must be at most 300 characters' })
  answer!: string;

  @ApiProperty({
    description: 'Display order on profile (0, 1, or 2)',
    example: 0,
    minimum: 0,
    maximum: 2,
  })
  @IsInt()
  @Min(0)
  @Max(2)
  order!: number;
}
