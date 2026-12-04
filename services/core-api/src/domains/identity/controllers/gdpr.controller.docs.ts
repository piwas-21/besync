/**
 * Swagger metadata for the GDPR controller routes that carry long descriptions.
 *
 * @module Identity/Gdpr
 */

import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';

export const ApiRequestDeletionDocs = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Request account deletion',
      description:
        'GDPR Art. 17 — Needs proof of recent authentication: your password, or (accounts that signed in ' +
        'with Google/Apple and have no password) a fresh ID token of the linked provider. Your account is deactivated immediately ' +
        'and all personal data permanently deleted after the grace period (ACCOUNT_PURGE_AFTER_DAYS, default ' +
        '30 days). You can reactivate by contacting support within this period.',
    }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Account deletion scheduled',
    }),
    ApiResponse({
      status: HttpStatus.UNAUTHORIZED,
      description: 'Missing or wrong password / token',
    }),
    ApiResponse({
      status: HttpStatus.FORBIDDEN,
      description: 'Social account is not linked to this user',
    }),
    ApiResponse({
      status: HttpStatus.TOO_MANY_REQUESTS,
      description: 'Too many attempts (5 per hour, and a lockout after wrong proofs)',
    }),
    ApiResponse({
      status: HttpStatus.SERVICE_UNAVAILABLE,
      description: 'Cannot verify safely right now (Redis down); retry later',
    })
  );
