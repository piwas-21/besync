/**
 * Password Reset DTOs
 *
 * Data Transfer Objects for password reset endpoints
 *
 * @module Identity/DTO
 */

import { IsEmail, IsString, Length, Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { NormalizeEmail } from './normalize-email';

/**
 * DTO for requesting a password reset
 */
export class RequestPasswordResetDto {
  @ApiProperty({
    description: 'Email address to send password reset link',
    example: 'user@example.com',
  })
  @NormalizeEmail()
  @IsEmail()
  email!: string;
}

/**
 * DTO for resetting password with token
 */
export class ResetPasswordDto {
  @ApiProperty({
    description: 'Password reset token (64 character hex string)',
    example: 'a1b2c3d4e5f6...',
  })
  @IsString()
  @Length(64, 64, { message: 'Token must be exactly 64 characters' })
  token!: string;

  @ApiProperty({
    description: 'New password (min 8 chars, must include uppercase, lowercase, number)',
    example: 'SecureP@ss123',
  })
  @IsString()
  @Length(8, 100)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, {
    message:
      'Password must contain at least one uppercase letter, one lowercase letter, and one number',
  })
  newPassword!: string;
}
