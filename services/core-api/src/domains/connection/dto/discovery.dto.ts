/**
 * Discovery DTO
 * Validation for discovery feed actions (like, pass)
 */

import { IsString, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class LikeProfileDto {
  @ApiProperty({
    example: '550e8400-e29b-41d4-a716-446655440000',
    description: 'ID of the user to like',
  })
  @IsString()
  @IsNotEmpty()
  toUserId!: string;
}

export class PassProfileDto {
  @ApiProperty({
    example: '550e8400-e29b-41d4-a716-446655440000',
    description: 'ID of the user to pass on',
  })
  @IsString()
  @IsNotEmpty()
  toUserId!: string;
}
