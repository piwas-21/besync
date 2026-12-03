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
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { CurrentUser } from '../decorators/current-user.decorator';
import { PhoneService } from '../services/phone.service';
import { SlidingWindowService } from '../../../common/redis/sliding-window.service';
import {
  OTP_SEND_RATE_LIMIT,
  OTP_VERIFY_RATE_LIMIT,
  UserRateLimit,
} from '../../safety/guards/user-throttler.guard';
import {
  SendOtpDto,
  VerifyOtpDto,
  OtpSentResponseDto,
  OtpVerifyResponseDto,
  VerificationStatusResponseDto,
  VerificationChannel,
} from '../dto/phone.dto';
import { consumePhoneQuota } from './phone-quota';
import { ApiPhoneStatusDocs, ApiSendOtpDocs, ApiVerifyOtpDocs } from './phone.controller.docs';

@ApiTags('Phone Verification')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('phone')
export class PhoneController {
  constructor(
    private readonly phoneService: PhoneService,
    /** Codes requested per (user, number) and per number overall; shared across instances. */
    private readonly windows: SlidingWindowService
  ) {}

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
  @ApiSendOtpDocs()
  async sendOtp(
    @CurrentUser('id') userId: string,
    @Body() dto: SendOtpDto
  ): Promise<OtpSentResponseDto> {
    const refundPhoneQuota = await this.consumePhoneQuota(userId, dto.phoneNumber);

    const channel = dto.channel || VerificationChannel.SMS;
    let result;
    try {
      result = await this.phoneService.requestOtp(userId, dto.phoneNumber, channel);
    } catch (error) {
      // No code left the building (provider down / not configured): the user's
      // quota (refunded by the interceptor on 503) and the number's must not be spent.
      if (error instanceof ServiceUnavailableException) {
        await refundPhoneQuota();
      }
      throw error;
    }

    return {
      id: result.id,
      status: result.status,
      channel: result.channel as VerificationChannel,
      message: `Verification code sent via ${channel}. Valid for 5 minutes.`,
    };
  }

  /** Per-user and per-number OTP quota (see phone-quota.ts); returns a function that refunds both hits. */
  private consumePhoneQuota(userId: string, phoneNumber: string): Promise<() => Promise<void>> {
    return consumePhoneQuota(this.windows, userId, phoneNumber);
  }

  /**
   * Verify submitted OTP code
   */
  @Post('verify')
  @HttpCode(HttpStatus.OK)
  // 10 checks per 10 minutes per user; on top of the 5-attempt cap per code.
  @UserRateLimit(OTP_VERIFY_RATE_LIMIT)
  @ApiVerifyOtpDocs()
  async verifyOtp(
    @CurrentUser('id') userId: string,
    @Body() dto: VerifyOtpDto
  ): Promise<OtpVerifyResponseDto> {
    return this.phoneService.confirmOtp(userId, dto.verificationId, dto.code);
  }

  /**
   * Get verification status
   */
  @Get('status/:id')
  @ApiPhoneStatusDocs()
  async getStatus(
    @CurrentUser('id') userId: string,
    @Param('id') id: string
  ): Promise<VerificationStatusResponseDto> {
    return this.phoneService.getVerificationStatusFor(userId, id);
  }
}
