/**
 * GDPR Service
 *
 * R3: GDPR Compliance — Data export, account deletion, consent tracking.
 *
 * GDPR Articles covered:
 * - Art. 15: Right of Access (data export, see GdprExportService)
 * - Art. 17: Right to Erasure (account deletion; the hard delete is AccountPurgeJob)
 * - Art. 7:  Consent management (persisted in consent_records)
 * - Art. 20: Data Portability (JSON export)
 */

import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { AuthService } from './auth.service';
import { DeletionReauthService } from './deletion-reauth.service';
import { GdprExportService } from './gdpr-export.service';
import {
  CONSENT_FIELDS,
  ConsentField,
  ConsentState,
  CURRENT_CONSENT_VERSION,
  summarizeConsent,
} from './gdpr-consent';
import { purgeDueAt, resolvePurgeAfterDays } from '../config/account-purge-config';
import { DeleteAccountDto } from '../dto/gdpr.dto';

export interface DataExportResult {
  requestId: string;
  status: 'QUEUED' | 'PROCESSING' | 'READY' | 'EXPIRED';
  estimatedReadyAt: Date;
}

export interface DeletionResult {
  success: boolean;
  scheduledAt: Date;
  completionDate: Date;
  message: string;
}

@Injectable()
export class GdprService {
  private readonly logger = new Logger(GdprService.name);
  /** Grace period before the purge job hard-deletes the account (ACCOUNT_PURGE_AFTER_DAYS). */
  private readonly purgeAfterDays: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly authService: AuthService,
    private readonly reauth: DeletionReauthService,
    private readonly exporter: GdprExportService,
    config: ConfigService
  ) {
    this.purgeAfterDays = resolvePurgeAfterDays(config.get<string>('ACCOUNT_PURGE_AFTER_DAYS'));
  }

  /**
   * GDPR Art. 15 + Art. 20: Data Export (Right of Access / Data Portability)
   *
   * In production, this would queue an async job and email the download link.
   */
  async requestDataExport(userId: string): Promise<DataExportResult> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    // In production: queue async export job, send email when ready
    // For now: return immediate acknowledgment
    const requestId = `export_${userId}_${Date.now()}`;
    const estimatedReadyAt = new Date(Date.now() + 48 * 60 * 60 * 1000); // 48h

    this.logger.log(`Data export requested for user ${userId}, requestId: ${requestId}`);

    return {
      requestId,
      status: 'QUEUED',
      estimatedReadyAt,
    };
  }

  /**
   * GDPR Art. 15: Get all user data (synchronous, for small datasets)
   * Returns all personal data in a portable JSON format.
   */
  async getUserData(userId: string): Promise<Record<string, unknown>> {
    return this.exporter.build(userId);
  }

  /**
   * GDPR Art. 17: Right to Erasure (Account Deletion)
   *
   * Needs proof of recent authentication (password, or a fresh social ID token), see
   * DeletionReauthService. Then a grace period of ACCOUNT_PURGE_AFTER_DAYS (default 30):
   * 1. Immediately: mark the account DELETED, end every session, hide it from every public
   *    response (discovery, profiles, chat and signal lists all require accountStatus ACTIVE).
   *    KNOWN GAP until the purge: the photo/voice FILES stay in R2 and are reachable by anyone who
   *    already knows the public CDN URL (they are no longer listed anywhere). They are kept on
   *    purpose so a reactivation within the grace period restores the profile intact.
   * 2. After the grace period: AccountPurgeJob hard-deletes the rows and the R2 objects.
   */
  async requestAccountDeletion(
    userId: string,
    proof: DeleteAccountDto = {}
  ): Promise<DeletionResult> {
    // 401/403 on wrong or missing proof, 429 when locked, 404 for an unknown user
    await this.reauth.assertRecentAuth(userId, proof);

    const now = new Date();
    const completionDate = purgeDueAt(now, this.purgeAfterDays);

    // Soft delete (mark as deleted, hide from discovery immediately) AND end every session
    // (tokenVersion bump, refresh tokens revoked, open sockets closed) in ONE transaction:
    // if the revoke fails, the deletion fails and nothing is half-done.
    await this.authService.revokeAllSessions(userId, [
      this.prisma.user.update({
        where: { id: userId },
        data: {
          accountStatus: 'DELETED',
          deletedAt: now,
        },
      }),
    ]);

    // Push tokens and notification preferences go right away (no pushes to a
    // deactivated account, and they are personal data).
    await Promise.all([
      this.prisma.deviceToken.deleteMany({ where: { userId } }),
      this.prisma.notificationPreference.deleteMany({ where: { userId } }),
    ]);

    this.logger.warn(
      `Account deletion requested for user ${userId}, scheduled for ${completionDate.toISOString()}`
    );

    return {
      success: true,
      scheduledAt: now,
      completionDate,
      message: `Your account has been deactivated immediately. All personal data will be permanently deleted after ${this.purgeAfterDays} days. You can reactivate within this period by contacting support.`,
    };
  }

  /**
   * GDPR Art. 7: Record user consent
   *
   * Every call appends one row per answered type (history is never rewritten); the current state
   * of a type is its newest row. The IP address is deliberately NOT stored (data minimisation).
   */
  async recordConsent(
    userId: string,
    consent: {
      privacyPolicy?: boolean;
      termsOfService?: boolean;
      dataProcessing?: boolean;
      marketingEmails?: boolean;
      analytics?: boolean;
      version?: string;
    }
  ): Promise<{ success: boolean; consentedAt: Date }> {
    const now = new Date();
    const version = consent.version ?? CURRENT_CONSENT_VERSION;

    const answered = (Object.keys(CONSENT_FIELDS) as ConsentField[]).filter(
      (field) => typeof consent[field] === 'boolean'
    );

    await this.prisma.consentRecord.createMany({
      data: answered.map((field) => ({
        userId,
        type: CONSENT_FIELDS[field],
        granted: consent[field] as boolean,
        version,
        createdAt: now,
      })),
    });

    this.logger.log(
      `Consent recorded for user ${userId} (${answered.length} types, version ${version})`
    );

    return { success: true, consentedAt: now };
  }

  /**
   * Undo a soft delete (support tooling; there is deliberately no public endpoint). Allowed only
   * while the purge has NOT started: the purge job stamps `purge_started_at` under the same row lock
   * as soon as it begins erasing, and from then on the account can no longer be reactivated.
   * Sessions stay revoked: the user signs in again.
   */
  async reactivateAccount(userId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<
        Array<{ account_status: string; purge_started_at: Date | null }>
      >`
        SELECT "account_status"::text AS "account_status", "purge_started_at"
        FROM "users" WHERE "id" = ${userId}::uuid FOR UPDATE`;
      const row = rows[0];
      if (!row) {
        throw new NotFoundException('User not found');
      }
      if (row.account_status !== 'DELETED') {
        throw new ConflictException('This account is not deleted');
      }
      if (row.purge_started_at) {
        throw new ConflictException(
          'This account is already being erased and can no longer be reactivated'
        );
      }
      await tx.user.update({
        where: { id: userId },
        data: { accountStatus: 'ACTIVE', deletedAt: null },
      });
    });
    this.logger.log(`Account reactivated for user ${userId}`);
  }

  /** Latest consent per type (null for a type the user never answered). */
  async getConsent(userId: string): Promise<ConsentState> {
    // The history is append-only and grows with every change: read only the newest row of each
    // type (indexed by userId, type, createdAt) instead of the whole history.
    const newest = await Promise.all(
      Object.values(CONSENT_FIELDS).map((type) =>
        this.prisma.consentRecord.findFirst({
          where: { userId, type },
          orderBy: { createdAt: 'desc' },
        })
      )
    );
    return summarizeConsent(newest.filter((row): row is NonNullable<typeof row> => row !== null));
  }
}
