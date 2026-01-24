/**
 * Phone Verification DTOs
 *
 * Request/Response DTOs for phone verification endpoints.
 *
 * @module PhoneDto
 */

import { IsString, IsEnum, IsNotEmpty, Matches, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export enum VerificationChannel {
  SMS = 'sms',
  WHATSAPP = 'whatsapp',
}

/**
 * Request to send OTP
 */
export class SendOtpDto {
  @ApiProperty({
    description: 'Phone number in E.164 format',
    example: '+31612345678',
  })
  @IsString()
  @IsNotEmpty()
  @Matches(/^\+[1-9]\d{1,14}$/, {
    message: 'Phone number must be in E.164 format (e.g., +31612345678)',
  })
  phoneNumber!: string;

  @ApiPropertyOptional({
    description: 'Verification channel',
    enum: VerificationChannel,
    default: VerificationChannel.SMS,
  })
  @IsOptional()
  @IsEnum(VerificationChannel)
  channel?: VerificationChannel = VerificationChannel.SMS;
}

/**
 * Request to verify OTP
 */
export class VerifyOtpDto {
  @ApiProperty({
    description: 'Verification ID from send-otp response',
    example: 'verify-id-123',
  })
  @IsString()
  @IsNotEmpty()
  verificationId!: string;

  @ApiProperty({
    description: '6-digit verification code',
    example: '123456',
  })
  @IsString()
  @IsNotEmpty()
  @Matches(/^\d{6}$/, {
    message: 'Code must be exactly 6 digits',
  })
  code!: string;
}

/**
 * Response for send-otp
 */
export class OtpSentResponseDto {
  @ApiProperty({ description: 'Verification ID for subsequent verify request' })
  id!: string;

  @ApiProperty({ description: 'Status of the verification request' })
  status!: string;

  @ApiProperty({ description: 'Channel used for sending', enum: VerificationChannel })
  channel!: VerificationChannel;

  @ApiProperty({ description: 'Human-readable message' })
  message!: string;
}

/**
 * Response for verify-otp
 */
export class OtpVerifyResponseDto {
  @ApiProperty({ description: 'Whether verification was successful' })
  success!: boolean;

  @ApiProperty({ description: 'Status of the verification' })
  status!: string;

  @ApiPropertyOptional({ description: 'Error message if verification failed' })
  error?: string;
}

/**
 * Response for verification status
 */
export class VerificationStatusResponseDto {
  @ApiProperty({ description: 'Verification ID' })
  id!: string;

  @ApiProperty({ description: 'Current status' })
  status!: string;
}
