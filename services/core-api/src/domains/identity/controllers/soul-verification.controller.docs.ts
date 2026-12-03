/**
 * Swagger metadata for the Soul Verification controller routes.
 *
 * @module SoulVerificationController
 */

import { applyDecorators } from '@nestjs/common';
import { ApiConsumes, ApiOperation, ApiResponse } from '@nestjs/swagger';
import {
  VerificationRequestResponseDto,
  VerificationResultDto,
  VerificationStatusDto,
} from '../dto/soul-verification.dto';

export const ApiInitiateVerificationDocs = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Start Soul Verification',
      description: 'Initiate verification process. Returns request ID for selfie upload.',
    }),
    ApiResponse({
      status: 200,
      description: 'Verification request created',
      type: VerificationRequestResponseDto,
    })
  );

export const ApiUploadSelfieDocs = () =>
  applyDecorators(
    ApiConsumes('multipart/form-data'),
    ApiOperation({
      summary: 'Upload verification selfie',
      description:
        'Upload live selfie (JPEG or PNG, max 5 MB) for face comparison. ' +
        'Image deleted after verification (GDPR compliant).',
    }),
    ApiResponse({
      status: 200,
      description: 'Verification result',
      type: VerificationResultDto,
    }),
    ApiResponse({
      status: 400,
      description: 'Missing, too large or non-image file; bad request id',
    })
  );

export const ApiVerificationStatusDocs = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Get verification status',
      description: 'Check if current user is Soul Verified (read from the account).',
    }),
    ApiResponse({
      status: 200,
      description: 'Verification status',
      type: VerificationStatusDto,
    })
  );
