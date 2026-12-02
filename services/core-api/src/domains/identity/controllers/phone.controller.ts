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
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { ThrottlerException } from '@nestjs/throttler';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { CurrentUser } from '../decorators/current-user.decorator';
import { PhoneService } from '../services/phone.service';
import { SlidingWindowService } from '../../../common/redis/sliding-window.service';
import {
  OTP_PHONE_GLOBAL_LIMIT,
  OTP_PHONE_USER_LIMIT,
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

  /**
   * Two per-number limits: one account towards one number (3 / 10 min) and a
   * higher ceiling for the number across everyone (10 / 10 min).
   *
   * What this does and does not protect: the per-user limit (3 / 10 min in
   * total) means one account can never exhaust the ceiling, so a single
   * attacker cannot lock a number out. The ceiling still bounds SMS spend on a
   * number, but it is NOT lockout-proof: four or more colluding accounts can
   * exhaust it for a 10-minute window. Account-creation friction is the real
   * defence against that.
   *
   * Returns a function that gives both hits back (used when no code was sent).
   */
  private async consumePhoneQuota(
    userId: string,
    phoneNumber: string
  ): Promise<() => Promise<void>> {
    const userKey = `${OTP_SEND_RATE_LIMIT.name}:user-phone:${userId}:${phoneNumber}`;
    const globalKey = `${OTP_SEND_RATE_LIMIT.name}:phone:${phoneNumber}`;

    const perUserPhone = await this.windows.tryConsume(
      userKey,
      OTP_PHONE_USER_LIMIT.limit,
      OTP_PHONE_USER_LIMIT.ttl
    );
    if (!perUserPhone.allowed) {
      throw new ThrottlerException();
    }

    const global = await this.windows.tryConsume(
      globalKey,
      OTP_PHONE_GLOBAL_LIMIT.limit,
      OTP_PHONE_GLOBAL_LIMIT.ttl
    );
    if (!global.allowed) {
      // This request is refused, so it must not use up the user's own quota
      await this.windows.refund(userKey, perUserPhone.token as string);
      throw new ThrottlerException();
    }

    return async () => {
      await this.windows.refund(userKey, perUserPhone.token as string);
      await this.windows.refund(globalKey, global.token as string);
    };
  }

  /**
   * Verify submitted OTP code
   */
  @Post('verify')
  @HttpCode(HttpStatus.OK)
  // 10 checks per 10 minutes per user; on top of the 5-attempt cap per code.
  @UserRateLimit(OTP_VERIFY_RATE_LIMIT)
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
    @Body() dto: VerifyOtpDto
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
    @Param('id') id: string
  ): Promise<VerificationStatusResponseDto> {
    return this.phoneService.getVerificationStatusFor(userId, id);
  }
}
