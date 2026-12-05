/**
 * Update Profile Prompt DTO
 *
 * Validates prompt answer update requests
 *
 * @module Identity/Prompts
 */

import { IsString, MinLength, MaxLength, IsOptional } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateProfilePromptDto {
  @ApiPropertyOptional({
    description: 'Updated answer to the prompt (5-300 characters)',
    example: 'Getting lost in new cities with no plan',
    minLength: 5,
    maxLength: 300,
  })
  @IsOptional()
  @IsString()
  @MinLength(5, { message: 'Answer must be at least 5 characters' })
  @MaxLength(300, { message: 'Answer must be at most 300 characters' })
  answer?: string;
}
