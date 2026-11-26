/**
 * Discovery DTO
 * Validation for discovery feed actions (like, pass)
 */

import { IsString, IsNotEmpty, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';

export class LikeProfileDto {
  @ApiProperty({
    example: '550e8400-e29b-41d4-a716-446655440000',
    description: 'ID of the user to like',
  })
  // Canonical lowercase: an uppercase UUID is the same user in Postgres.
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.toLowerCase() : value,
  )
  @IsUUID()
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
