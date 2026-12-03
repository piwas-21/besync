/**
 * Swagger metadata for the phone verification controller routes.
 *
 * @module PhoneController
 */

import { applyDecorators } from '@nestjs/common';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import {
  OtpSentResponseDto,
  OtpVerifyResponseDto,
  VerificationStatusResponseDto,
} from '../dto/phone.dto';

export const ApiSendOtpDocs = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Send verification code',
      description: 'Send OTP via SMS or WhatsApp. WhatsApp preferred in EU/Turkey.',
    }),
    ApiResponse({
      status: 200,
      description: 'Verification code sent',
      type: OtpSentResponseDto,
    }),
    ApiResponse({
      status: 400,
      description: 'Invalid phone number format',
    }),
    ApiResponse({ status: 429, description: 'Too many codes requested' })
  );

export const ApiVerifyOtpDocs = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Verify submitted code',
      description:
        'Verify the 6-digit code entered by the user. On success the logged-in user is marked phone-verified.',
    }),
    ApiResponse({
      status: 200,
      description: 'Verification result',
      type: OtpVerifyResponseDto,
    }),
    ApiResponse({ status: 409, description: 'Phone number belongs to another account' })
  );

export const ApiPhoneStatusDocs = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Get verification status',
      description: 'Check current status of a verification request you started.',
    }),
    ApiResponse({
      status: 200,
      description: 'Verification status',
      type: VerificationStatusResponseDto,
    }),
    ApiResponse({
      status: 404,
      description: 'Verification not found',
    })
  );
