/** Swagger decorator bundles for SyncSignalController (documentation only, no behaviour). */

import { HttpStatus, applyDecorators } from '@nestjs/common';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import {
  AcceptSignalResponseDto,
  ReceivedSignalDto,
  RemainingSignalsDto,
  SignalResponseDto,
} from '../dto/sync-signal.dto';

export const ApiSendSignal = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Send a Sync Signal (Super Like)',
      description:
        'Send a Sync Signal to express special interest. Includes mandatory message. ' +
        'Requires a verified email or phone. ' +
        'Free users: 1/day. Premium users: 5/day.',
    }),
    ApiResponse({
      status: HttpStatus.CREATED,
      description: 'Signal sent successfully',
      type: SignalResponseDto,
    }),
    ApiResponse({
      status: HttpStatus.BAD_REQUEST,
      description: 'Invalid request or signal to yourself',
    }),
    ApiResponse({
      status: HttpStatus.FORBIDDEN,
      description: 'Sender has no verified email or phone',
    }),
    ApiResponse({
      status: HttpStatus.NOT_FOUND,
      description: 'Target user not found (also returned for inactive or blocked users)',
    }),
    ApiResponse({
      status: HttpStatus.CONFLICT,
      description: 'A Sync Signal to this user was already sent',
    }),
    ApiResponse({
      status: HttpStatus.TOO_MANY_REQUESTS,
      description: 'Daily Sync Signal limit reached',
    })
  );

export const ApiReceivedSignals = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Get received Sync Signals',
      description:
        'Returns the newest non-expired, not yet accepted Sync Signals received by the user, each with the item the sender reacted to (optional limit, default 100, max 200)',
    }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'List of received signals',
      type: [ReceivedSignalDto],
    })
  );

export const ApiAcceptSignal = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Accept a received Sync Signal (match)',
      description:
        'Only the receiver. Creates (or reuses) the ACTIVE match and its conversation and marks ' +
        'the signal answered. Idempotent. Spends no daily like and no Sync Signal. Unknown, ' +
        'expired, not yours, sender gone/paused or blocked: the same 404.',
    }),
    ApiResponse({ status: HttpStatus.OK, type: AcceptSignalResponseDto }),
    ApiResponse({ status: HttpStatus.FORBIDDEN, description: 'Your account is not active' }),
    ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'Sync Signal not found' }),
    ApiResponse({
      status: HttpStatus.CONFLICT,
      description: 'PROFILE_PAUSED (resume first) or YOUR_TURN_LIMIT',
    })
  );

export const ApiRemainingSignals = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Get remaining Sync Signals for today',
      description: 'Returns count of signals remaining and daily limit based on subscription',
    }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Remaining signals info',
      type: RemainingSignalsDto,
    })
  );
