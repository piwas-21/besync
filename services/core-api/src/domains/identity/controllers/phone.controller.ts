/**
 * Phone Verification Controller
 *
 * REST endpoints for phone verification. Every route requires a logged-in
 * user: the OTP is bound to the user who requested it, and a successful
 * verification marks that user's phone as verified.
 * Part of Sprint 2: Trust & Safety.
 *
 * @module PhoneController
 */

import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { ThrottlerException } from '@nestjs/throttler';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { CurrentUser } from '../decorators/current-user.decorator';
import { PhoneService } from '../services/phone.service';
import {
  OTP_SEND_RATE_LIMIT,
  UserRateLimit,
  SlidingWindowLimiter,
} from '../../safety/guards/user-throttler.guard';
import {
  SendOtpDto,
  VerifyOtpDto,
  OtpSentResponseDto,
  OtpVerifyResponseDto,
  VerificationStatusResponseDto,
  VerificationChannel,
} from '../dto/phone.dto';

@ApiTags('Phone Verification')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('phone')
export class PhoneController {
  /** Codes requested per number, whoever asks (stops one number being spammed from many accounts). */
  private readonly phoneLimiter = new SlidingWindowLimiter();

  constructor(private readonly phoneService: PhoneService) {}

  /**
   * Send OTP to phone number
   *
   * Supports WhatsApp + SMS hybrid (ADR-003).
   * User chooses preferred channel.
   */
  @Post('send-otp')
  @HttpCode(HttpStatus.OK)
  // 3 codes per 10 minutes per user (and per number, below); invalid requests
  // (400/404) do not use up the quota. The global per-IP limits still apply.
  @UserRateLimit(OTP_SEND_RATE_LIMIT)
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
  @ApiResponse({ status: 429, description: 'Too many codes requested' })
  async sendOtp(
    @CurrentUser('id') userId: string,
    @Body() dto: SendOtpDto,
  ): Promise<OtpSentResponseDto> {
    const perPhone = this.phoneLimiter.tryConsume(
      `${OTP_SEND_RATE_LIMIT.name}:phone:${dto.phoneNumber}`,
      OTP_SEND_RATE_LIMIT.limit,
      OTP_SEND_RATE_LIMIT.ttl,
    );
    if (!perPhone.allowed) {
      throw new ThrottlerException();
    }

    const channel = dto.channel || VerificationChannel.SMS;
    const result = await this.phoneService.requestOtp(userId, dto.phoneNumber, channel);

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
    description:
      'Verify the 6-digit code entered by the user. On success the logged-in user is marked phone-verified.',
  })
  @ApiResponse({
    status: 200,
    description: 'Verification result',
    type: OtpVerifyResponseDto,
  })
  @ApiResponse({ status: 409, description: 'Phone number belongs to another account' })
  async verifyOtp(
    @CurrentUser('id') userId: string,
    @Body() dto: VerifyOtpDto,
  ): Promise<OtpVerifyResponseDto> {
    return this.phoneService.confirmOtp(userId, dto.verificationId, dto.code);
  }

  /**
   * Get verification status
   */
  @Get('status/:id')
  @ApiOperation({
    summary: 'Get verification status',
    description: 'Check current status of a verification request you started.',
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
  async getStatus(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
  ): Promise<VerificationStatusResponseDto> {
    return this.phoneService.getVerificationStatusFor(userId, id);
  }
}
