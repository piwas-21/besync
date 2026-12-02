/**
 * GDPR Controller
 *
 * R3: GDPR Compliance Endpoints
 *
 * Endpoints:
 * - GET  /gdpr/data          → Get all personal data (Art. 15)
 * - POST /gdpr/export        → Request data export package (Art. 20)
 * - POST /gdpr/consent       → Record user consent (Art. 7)
 * - GET  /gdpr/consent       → Current consent state (Art. 7)
 * - POST /gdpr/delete        → Request account deletion (Art. 17), needs proof of recent auth
 */

import { Controller, Get, Post, Body, Request, UseGuards, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { GdprService } from '../services/gdpr.service';
import { DeleteAccountDto, RecordConsentDto } from '../dto/gdpr.dto';
import { UserRateLimit, UserRateLimitOptions } from '../../safety/guards/user-throttler.guard';

/**
 * Deletion attempts per user: 5 per hour. Every attempt counts (no refund), a wrong password and a
 * correct one alike; the finer per-user lockout of wrong proofs lives in DeletionReauthService.
 */
export const DELETE_ACCOUNT_RATE_LIMIT: UserRateLimitOptions = {
  name: 'gdpr-delete',
  limit: 5,
  ttl: 60 * 60 * 1000,
  refundStatuses: [],
};

interface AuthenticatedRequest extends Request {
  user: {
    sub: string;
    email: string;
    isPremium?: boolean;
  };
}

@ApiTags('GDPR')
@Controller('gdpr')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class GdprController {
  constructor(private readonly gdprService: GdprService) {}

  /**
   * GDPR Art. 15: Right of Access
   * Returns all personal data as a JSON object.
   */
  @Get('data')
  @ApiOperation({
    summary: 'Get all personal data',
    description:
      'GDPR Art. 15 — Returns all personal data associated with your account ' +
      'in a structured, portable JSON format.',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Personal data returned',
  })
  async getPersonalData(@Request() req: AuthenticatedRequest) {
    return this.gdprService.getUserData(req.user.sub);
  }

  /**
   * GDPR Art. 20: Data Portability
   * Queues an export and sends download link via email.
   */
  @Post('export')
  @ApiOperation({
    summary: 'Request data export',
    description:
      'GDPR Art. 20 — Queues a full data export. You will receive an email ' +
      'with a download link within 48 hours.',
  })
  @ApiResponse({
    status: HttpStatus.ACCEPTED,
    description: 'Data export queued',
  })
  async requestExport(@Request() req: AuthenticatedRequest) {
    return this.gdprService.requestDataExport(req.user.sub);
  }

  /**
   * GDPR Art. 7: Consent Management
   */
  @Post('consent')
  @ApiOperation({
    summary: 'Record consent',
    description:
      'GDPR Art. 7 — Records explicit consent for privacy policy, terms of service, ' +
      'data processing, and optional marketing communications.',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Consent recorded',
  })
  async recordConsent(@Request() req: AuthenticatedRequest, @Body() dto: RecordConsentDto) {
    return this.gdprService.recordConsent(req.user.sub, dto);
  }

  /**
   * GDPR Art. 7: latest stored consent per type
   */
  @Get('consent')
  @ApiOperation({
    summary: 'Get current consent',
    description:
      'GDPR Art. 7 — The latest recorded answer (and policy version) for each consent type.',
  })
  @ApiResponse({ status: HttpStatus.OK, description: 'Current consent state' })
  async getConsent(@Request() req: AuthenticatedRequest) {
    return this.gdprService.getConsent(req.user.sub);
  }

  /**
   * GDPR Art. 17: Right to Erasure
   */
  @Post('delete')
  @UserRateLimit(DELETE_ACCOUNT_RATE_LIMIT)
  @ApiOperation({
    summary: 'Request account deletion',
    description:
      'GDPR Art. 17 — Needs proof of recent authentication: your password, or (accounts that signed in ' +
      'with Google/Apple and have no password) a fresh ID token of the linked provider. Your account is deactivated immediately ' +
      'and all personal data permanently deleted after the grace period (ACCOUNT_PURGE_AFTER_DAYS, default ' +
      '30 days). You can reactivate by contacting support within this period.',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Account deletion scheduled',
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'Missing or wrong password / token',
  })
  @ApiResponse({
    status: HttpStatus.FORBIDDEN,
    description: 'Social account is not linked to this user',
  })
  @ApiResponse({
    status: HttpStatus.TOO_MANY_REQUESTS,
    description: 'Too many attempts (5 per hour, and a lockout after wrong proofs)',
  })
  @ApiResponse({
    status: HttpStatus.SERVICE_UNAVAILABLE,
    description: 'Cannot verify safely right now (Redis down); retry later',
  })
  async requestDeletion(@Request() req: AuthenticatedRequest, @Body() dto: DeleteAccountDto) {
    return this.gdprService.requestAccountDeletion(req.user.sub, dto);
  }
}
