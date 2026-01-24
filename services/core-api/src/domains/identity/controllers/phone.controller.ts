/**
 * Phone Verification Controller
 *
 * REST endpoints for phone verification.
 * Part of Sprint 2: Trust & Safety.
 *
 * @module PhoneController
 */

import { Controller, Post, Get, Body, Param, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { PhoneService } from '../services/phone.service';
import {
  SendOtpDto,
  VerifyOtpDto,
  OtpSentResponseDto,
  OtpVerifyResponseDto,
  VerificationStatusResponseDto,
  VerificationChannel,
} from '../dto/phone.dto';

@ApiTags('Phone Verification')
@Controller('phone')
export class PhoneController {
  constructor(private readonly phoneService: PhoneService) {}

  /**
   * Send OTP to phone number
   *
   * Supports WhatsApp + SMS hybrid (ADR-003).
   * User chooses preferred channel.
   */
  @Post('send-otp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Send verification code',
    description: 'Send OTP via SMS or WhatsApp. WhatsApp preferred in EU/Turkey.',
  })
  @ApiResponse({
    status: 200,
    description: 'Verification code sent',
    type: OtpSentResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid phone number format',
  })
  async sendOtp(@Body() dto: SendOtpDto): Promise<OtpSentResponseDto> {
    const channel = dto.channel || VerificationChannel.SMS;
    const result = await this.phoneService.sendVerificationCode(dto.phoneNumber, channel);

    return {
      id: result.id,
      status: result.status,
      channel: result.channel as VerificationChannel,
      message: `Verification code sent via ${channel}. Valid for 5 minutes.`,
    };
  }

  /**
   * Verify submitted OTP code
   */
  @Post('verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Verify submitted code',
    description: 'Verify the 6-digit code entered by user.',
  })
  @ApiResponse({
    status: 200,
    description: 'Verification result',
    type: OtpVerifyResponseDto,
  })
  async verifyOtp(@Body() dto: VerifyOtpDto): Promise<OtpVerifyResponseDto> {
    return this.phoneService.verifyCode(dto.verificationId, dto.code);
  }

  /**
   * Get verification status
   */
  @Get('status/:id')
  @ApiOperation({
    summary: 'Get verification status',
    description: 'Check current status of a verification request.',
  })
  @ApiResponse({
    status: 200,
    description: 'Verification status',
    type: VerificationStatusResponseDto,
  })
  @ApiResponse({
    status: 404,
    description: 'Verification not found',
  })
  async getStatus(@Param('id') id: string): Promise<VerificationStatusResponseDto> {
    return this.phoneService.getVerificationStatus(id);
  }
}
