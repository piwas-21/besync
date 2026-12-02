/**
 * Email Verification DTOs
 *
 * Data Transfer Objects for email verification endpoints
 *
 * @module Identity/DTO
 */

import { IsEmail, IsString, Length } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { NormalizeEmail } from './normalize-email';

/**
 * DTO for verifying email with token
 */
export class VerifyEmailDto {
  @ApiProperty({
    description: 'Email verification token (64 character hex string)',
    example: 'a1b2c3d4e5f6...',
  })
  @IsString()
  @Length(64, 64, { message: 'Token must be exactly 64 characters' })
  token!: string;
}

/**
 * DTO for resending verification email
 */
export class ResendVerificationDto {
  @ApiProperty({
    description: 'Email address to resend verification to',
    example: 'user@example.com',
  })
  @NormalizeEmail()
  @IsEmail()
  email!: string;
}
