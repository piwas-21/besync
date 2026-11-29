/**
 * GDPR Service - Unit Tests
 *
 * Deletion (re-auth, soft delete, session revoke), consent persistence, export delegation.
 * The export contents are covered by gdpr-export.service.spec.ts, the proof checks by
 * deletion-reauth.service.spec.ts and the hard delete by account-purge.job.spec.ts.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { GdprService } from '../services/gdpr.service';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { AuthService } from './auth.service';
import { DeletionReauthService } from './deletion-reauth.service';
import { GdprExportService } from './gdpr-export.service';

const mockUser = {
  id: 'user-123',
  email: 'test@besync.app',
  accountStatus: 'ACTIVE' as const,
};

const mockPrisma = {
  user: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  deviceToken: { deleteMany: jest.fn() },
  notificationPreference: { deleteMany: jest.fn() },
  consentRecord: { createMany: jest.fn(), findFirst: jest.fn() },
  $transaction: jest.fn(),
};

const mockTx = { $queryRaw: jest.fn(), user: { update: jest.fn() } };

const mockAuthService = { revokeAllSessions: jest.fn() };
const mockReauth = { assertRecentAuth: jest.fn() };
const mockExporter = { build: jest.fn() };

async function createService(env: Record<string, string | undefined> = {}): Promise<GdprService> {
  const module: TestingModule = await Test.createTestingModule({
    providers: [
      GdprService,
      { provide: PrismaService, useValue: mockPrisma },
      { provide: AuthService, useValue: mockAuthService },
      { provide: DeletionReauthService, useValue: mockReauth },
      { provide: GdprExportService, useValue: mockExporter },
      { provide: ConfigService, useValue: { get: (key: string) => env[key] } },
    ],
  }).compile();
  return module.get<GdprService>(GdprService);
}

describe('GdprService', () => {
  let service: GdprService;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockAuthService.revokeAllSessions.mockResolvedValue(undefined);
    mockReauth.assertRecentAuth.mockResolvedValue(undefined);
    mockPrisma.deviceToken.deleteMany.mockResolvedValue({ count: 0 });
    mockPrisma.notificationPreference.deleteMany.mockResolvedValue({ count: 0 });
    mockPrisma.consentRecord.createMany.mockResolvedValue({ count: 0 });
    mockPrisma.consentRecord.findFirst.mockResolvedValue(null);
    mockPrisma.$transaction.mockImplementation(async (fn: (tx: typeof mockTx) => unknown) =>
      fn(mockTx)
    );
    service = await createService();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  // ============================================
  // GET USER DATA (Art. 15) - delegates to the exporter
  // ============================================
  describe('getUserData', () => {
    it('returns what the export service builds for this user', async () => {
      const built = { exportedAt: 'now' };
      mockExporter.build.mockResolvedValue(built);

      await expect(service.getUserData('user-123')).resolves.toBe(built);
      expect(mockExporter.build).toHaveBeenCalledWith('user-123');
    });

    it('propagates NotFoundException for an unknown user', async () => {
      mockExporter.build.mockRejectedValue(new NotFoundException('User not found'));

      await expect(service.getUserData('nonexistent')).rejects.toThrow(NotFoundException);
    });
  });

  // ============================================
  // REQUEST DATA EXPORT (Art. 20)
  // ============================================
  describe('requestDataExport', () => {
    it('should return queued export request', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(mockUser);

      const result = await service.requestDataExport('user-123');

      expect(result.status).toBe('QUEUED');
      expect(result.requestId).toContain('export_user-123');
      expect(result.estimatedReadyAt).toBeInstanceOf(Date);
    });

    it('should throw NotFoundException when user not found', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);

      await expect(service.requestDataExport('nonexistent')).rejects.toThrow(NotFoundException);
    });
  });

  // ============================================
  // ACCOUNT DELETION (Art. 17)
  // ============================================
  describe('requestAccountDeletion', () => {
    const proof = { password: 'my-password' };

    it('checks the proof of recent authentication FIRST, with the caller id and the proof', async () => {
      mockPrisma.user.update.mockResolvedValue({});

      await service.requestAccountDeletion('user-123', proof);

      expect(mockReauth.assertRecentAuth).toHaveBeenCalledWith('user-123', proof);
      expect(mockReauth.assertRecentAuth.mock.invocationCallOrder[0]).toBeLessThan(
        mockAuthService.revokeAllSessions.mock.invocationCallOrder[0] as number
      );
    });

    it.each([
      ['wrong or missing proof (401)', new UnauthorizedException('Incorrect password')],
      ['an unlinked social account (403)', new ForbiddenException('not linked')],
    ])('deletes NOTHING when the proof fails: %s', async (_label, error) => {
      mockReauth.assertRecentAuth.mockRejectedValue(error);

      await expect(service.requestAccountDeletion('user-123', proof)).rejects.toThrow(error);

      expect(mockPrisma.user.update).not.toHaveBeenCalled();
      expect(mockAuthService.revokeAllSessions).not.toHaveBeenCalled();
      expect(mockPrisma.deviceToken.deleteMany).not.toHaveBeenCalled();
    });

    it('a locked-out user (429) deletes nothing either', async () => {
      mockReauth.assertRecentAuth.mockRejectedValue(
        Object.assign(new Error('Too many'), { status: 429 })
      );

      await expect(service.requestAccountDeletion('user-123', proof)).rejects.toMatchObject({
        status: 429,
      });
      expect(mockAuthService.revokeAllSessions).not.toHaveBeenCalled();
    });

    it('should soft-delete user immediately', async () => {
      mockPrisma.user.update.mockResolvedValue({ ...mockUser, accountStatus: 'DELETED' });

      const result = await service.requestAccountDeletion('user-123', proof);

      expect(result.success).toBe(true);
      expect(result.scheduledAt).toBeInstanceOf(Date);
      expect(result.completionDate).toBeInstanceOf(Date);
      expect(mockPrisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-123' },
        data: {
          accountStatus: 'DELETED',
          deletedAt: expect.any(Date),
        },
      });
    });

    it('should mark DELETED and revoke every session (tokenVersion, refresh tokens, sockets) in ONE transaction', async () => {
      const deleteUpdate = Promise.resolve({ ...mockUser, accountStatus: 'DELETED' });
      mockPrisma.user.update.mockReturnValue(deleteUpdate);

      await service.requestAccountDeletion('user-123', proof);

      // the status update is handed to revokeAllSessions to run inside its transaction
      expect(mockAuthService.revokeAllSessions).toHaveBeenCalledWith('user-123', [deleteUpdate]);
      expect(mockPrisma.user.update).toHaveBeenCalledTimes(1);
    });

    it('should fail the deletion (and clear nothing else) when the revoke fails', async () => {
      mockPrisma.user.update.mockResolvedValue({});
      mockAuthService.revokeAllSessions.mockRejectedValue(new Error('tx failed'));

      await expect(service.requestAccountDeletion('user-123', proof)).rejects.toThrow('tx failed');

      expect(mockPrisma.deviceToken.deleteMany).not.toHaveBeenCalled();
    });

    it('should clear device tokens and notification preferences', async () => {
      mockPrisma.user.update.mockResolvedValue({ ...mockUser, accountStatus: 'DELETED' });

      await service.requestAccountDeletion('user-123', proof);

      expect(mockPrisma.deviceToken.deleteMany).toHaveBeenCalledWith({
        where: { userId: 'user-123' },
      });
      expect(mockPrisma.notificationPreference.deleteMany).toHaveBeenCalledWith({
        where: { userId: 'user-123' },
      });
    });

    it('should set a 30-day completion date by default and say so', async () => {
      mockPrisma.user.update.mockResolvedValue({});

      const result = await service.requestAccountDeletion('user-123', proof);

      const daysDiff =
        (result.completionDate.getTime() - result.scheduledAt.getTime()) / (1000 * 60 * 60 * 24);
      expect(Math.round(daysDiff)).toBe(30);
      expect(result.message).toContain('30 days');
    });

    it('uses ACCOUNT_PURGE_AFTER_DAYS for both the completion date and the promise in the message', async () => {
      const custom = await createService({ ACCOUNT_PURGE_AFTER_DAYS: '14' });
      mockPrisma.user.update.mockResolvedValue({});

      const result = await custom.requestAccountDeletion('user-123', proof);

      const daysDiff =
        (result.completionDate.getTime() - result.scheduledAt.getTime()) / (1000 * 60 * 60 * 24);
      expect(Math.round(daysDiff)).toBe(14);
      expect(result.message).toContain('14 days');
    });

    it('refuses to boot with an invalid ACCOUNT_PURGE_AFTER_DAYS', async () => {
      await expect(createService({ ACCOUNT_PURGE_AFTER_DAYS: '0' })).rejects.toThrow(
        /ACCOUNT_PURGE_AFTER_DAYS/
      );
    });

    it('propagates NotFoundException from the proof check for an unknown user', async () => {
      mockReauth.assertRecentAuth.mockRejectedValue(new NotFoundException('User not found'));

      await expect(service.requestAccountDeletion('nonexistent', proof)).rejects.toThrow(
        NotFoundException
      );
      expect(mockAuthService.revokeAllSessions).not.toHaveBeenCalled();
    });
  });

  // ============================================
  // REACTIVATION (grace period only)
  // ============================================
  describe('reactivateAccount', () => {
    it('restores a soft-deleted account whose purge has not started', async () => {
      mockTx.$queryRaw.mockResolvedValue([{ account_status: 'DELETED', purge_started_at: null }]);

      await service.reactivateAccount('user-123');

      expect(mockTx.user.update).toHaveBeenCalledWith({
        where: { id: 'user-123' },
        data: { accountStatus: 'ACTIVE', deletedAt: null },
      });
    });

    it('is REFUSED (409) once the purge job has started erasing, and changes nothing', async () => {
      mockTx.$queryRaw.mockResolvedValue([
        { account_status: 'DELETED', purge_started_at: new Date() },
      ]);

      await expect(service.reactivateAccount('user-123')).rejects.toThrow(ConflictException);
      await expect(service.reactivateAccount('user-123')).rejects.toThrow(/already being erased/);

      expect(mockTx.user.update).not.toHaveBeenCalled();
    });

    it('takes the row lock (FOR UPDATE) so it serialises with the purge claim', async () => {
      mockTx.$queryRaw.mockResolvedValue([{ account_status: 'DELETED', purge_started_at: null }]);

      await service.reactivateAccount('user-123');

      const sql = ((mockTx.$queryRaw.mock.calls[0] as unknown[])[0] as string[]).join('?');
      expect(sql).toMatch(/FOR UPDATE/);
      expect(sql).toContain('purge_started_at');
    });

    it('refuses an account that is not deleted, and an unknown one', async () => {
      mockTx.$queryRaw.mockResolvedValueOnce([
        { account_status: 'ACTIVE', purge_started_at: null },
      ]);
      await expect(service.reactivateAccount('user-123')).rejects.toThrow(ConflictException);

      mockTx.$queryRaw.mockResolvedValueOnce([]);
      await expect(service.reactivateAccount('nope')).rejects.toThrow(NotFoundException);
      expect(mockTx.user.update).not.toHaveBeenCalled();
    });
  });

  // ============================================
  // CONSENT (Art. 7)
  // ============================================
  describe('recordConsent', () => {
    it('persists one row per answered type (not just a log line)', async () => {
      const result = await service.recordConsent('user-123', {
        privacyPolicy: true,
        termsOfService: true,
        dataProcessing: true,
        marketingEmails: false,
      });

      expect(result.success).toBe(true);
      expect(result.consentedAt).toBeInstanceOf(Date);
      expect(mockPrisma.consentRecord.createMany).toHaveBeenCalledTimes(1);
      const { data } = mockPrisma.consentRecord.createMany.mock.calls[0][0];
      expect(data).toEqual([
        expect.objectContaining({ userId: 'user-123', type: 'PRIVACY_POLICY', granted: true }),
        expect.objectContaining({ userId: 'user-123', type: 'TERMS_OF_SERVICE', granted: true }),
        expect.objectContaining({ userId: 'user-123', type: 'DATA_PROCESSING', granted: true }),
        expect.objectContaining({ userId: 'user-123', type: 'MARKETING_EMAILS', granted: false }),
      ]);
    });

    it('does not invent an answer for marketing emails when the user did not give one', async () => {
      await service.recordConsent('user-123', {
        privacyPolicy: true,
        termsOfService: true,
        dataProcessing: true,
      });

      const { data } = mockPrisma.consentRecord.createMany.mock.calls[0][0];
      expect(data.map((row: { type: string }) => row.type)).toEqual([
        'PRIVACY_POLICY',
        'TERMS_OF_SERVICE',
        'DATA_PROCESSING',
      ]);
    });

    it('stores the policy version the client saw, or the current one by default', async () => {
      await service.recordConsent('user-123', {
        privacyPolicy: true,
        termsOfService: true,
        dataProcessing: true,
        version: '2026-01',
      });
      await service.recordConsent('user-123', {
        privacyPolicy: true,
        termsOfService: true,
        dataProcessing: true,
      });

      expect(mockPrisma.consentRecord.createMany.mock.calls[0][0].data[0].version).toBe('2026-01');
      expect(mockPrisma.consentRecord.createMany.mock.calls[1][0].data[0].version).toBe('2026-11');
    });

    it('records a WITHDRAWAL (granted false) as a new row too', async () => {
      await service.recordConsent('user-123', {
        privacyPolicy: true,
        termsOfService: true,
        dataProcessing: false,
      });

      const { data } = mockPrisma.consentRecord.createMany.mock.calls[0][0];
      expect(data[2]).toMatchObject({ type: 'DATA_PROCESSING', granted: false });
    });

    it('stamps every row with the same time as the response', async () => {
      const result = await service.recordConsent('user-123', {
        privacyPolicy: true,
        termsOfService: true,
        dataProcessing: true,
      });

      const { data } = mockPrisma.consentRecord.createMany.mock.calls[0][0];
      for (const row of data) expect(row.createdAt).toBe(result.consentedAt);
    });

    it('fails (and reports no success) when the rows cannot be stored', async () => {
      mockPrisma.consentRecord.createMany.mockRejectedValue(new Error('db down'));

      await expect(
        service.recordConsent('user-123', {
          privacyPolicy: true,
          termsOfService: true,
          dataProcessing: true,
        })
      ).rejects.toThrow('db down');
    });
  });

  describe('recordConsent analytics', () => {
    it('writes only the answered analytics row', async () => {
      await service.recordConsent('user-123', { analytics: true });
      const { data } = mockPrisma.consentRecord.createMany.mock.calls[0][0];
      expect(data).toEqual([
        expect.objectContaining({ userId: 'user-123', type: 'ANALYTICS', granted: true }),
      ]);
    });
  });

  describe('getConsent', () => {
    it('returns the newest answer per type, null for a type never answered', async () => {
      const old = new Date('2026-01-01');
      const recent = new Date('2026-06-01');
      const newest: Record<string, unknown> = {
        DATA_PROCESSING: {
          type: 'DATA_PROCESSING',
          granted: false,
          version: '2026-06',
          createdAt: recent,
        },
        PRIVACY_POLICY: {
          type: 'PRIVACY_POLICY',
          granted: true,
          version: '2026-01',
          createdAt: old,
        },
      };
      mockPrisma.consentRecord.findFirst.mockImplementation(
        async ({ where }: { where: { type: string } }) => newest[where.type] ?? null
      );

      const state = await service.getConsent('user-123');

      // one bounded read per consent type, never the whole history
      expect(mockPrisma.consentRecord.findFirst).toHaveBeenCalledTimes(7);
      expect(mockPrisma.consentRecord.findFirst).toHaveBeenCalledWith({
        where: { userId: 'user-123', type: 'DATA_PROCESSING' },
        orderBy: { createdAt: 'desc' },
      });
      expect(state.dataProcessing).toEqual({
        granted: false,
        version: '2026-06',
        recordedAt: recent,
      });
      expect(state.privacyPolicy).toEqual({ granted: true, version: '2026-01', recordedAt: old });
      expect(state.termsOfService).toBeNull();
      expect(state.marketingEmails).toBeNull();
      // T-114: the special-category consents are part of the state (null = never answered)
      expect(state.sensitiveReligion).toBeNull();
      expect(state.sensitivePolitics).toBeNull();
    });

    it('reports a granted sensitive consent', async () => {
      const at = new Date('2026-11-29');
      mockPrisma.consentRecord.findFirst.mockImplementation(
        async ({ where }: { where: { type: string } }) =>
          where.type === 'SENSITIVE_POLITICS'
            ? { type: 'SENSITIVE_POLITICS', granted: true, version: '2026-11', createdAt: at }
            : null
      );

      const state = await service.getConsent('user-123');

      expect(state.sensitivePolitics).toEqual({
        granted: true,
        version: '2026-11',
        recordedAt: at,
      });
      expect(state.sensitiveReligion).toBeNull();
    });
  });

  describe('recordConsent never writes the special-category types (T-114)', () => {
    it('ignores sensitiveReligion / sensitivePolitics even if a caller passes them', async () => {
      mockPrisma.consentRecord.createMany.mockResolvedValue({ count: 1 });

      await service.recordConsent('user-123', {
        privacyPolicy: true,
        sensitiveReligion: true,
        sensitivePolitics: true,
      } as never);

      const rows = mockPrisma.consentRecord.createMany.mock.calls[0][0].data as { type: string }[];
      expect(rows.map((r) => r.type)).toEqual(['PRIVACY_POLICY']);
    });
  });
});
