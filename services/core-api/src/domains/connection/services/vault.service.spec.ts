/**
 * VaultService Unit Tests
 *
 * Tests for The Vault feature - encrypted dealbreaker storage:
 * envelope format, AAD user binding, GCM tag length, key rotation,
 * legacy-format compatibility, and decrypt-failure handling.
 */

import * as crypto from 'crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { Logger, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { MIN_SECRET_LENGTH, VaultDecryptionException, VaultService } from './vault.service';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { DealbreakersDto, UpdateVaultDto } from '../dto/vault.dto';

const SECRET = 'test-encryption-secret-at-least-32-characters';
const OLD_SECRET = 'old-rotated-away-secret-at-least-32-characters';
const SALT = 'besync-vault-salt';

describe('VaultService', () => {
  let service: VaultService;
  let prisma: jest.Mocked<PrismaService>;

  const mockUserId = '123e4567-e89b-12d3-a456-426614174000';
  const otherUserId = '00000000-0000-4000-8000-000000000002';
  const mockVaultId = '987fcdeb-51a2-3bc4-d567-890123456789';

  const mockDealbreakers: DealbreakersDto = {
    physical: { minAge: 25, maxAge: 35, minHeight: 160, maxHeight: 180 },
    lifestyle: {
      acceptSmokers: false,
      acceptDrinkers: true,
      acceptWithChildren: true,
      acceptPetOwners: true,
    },
    values: {
      relationshipGoals: ['LONG_TERM', 'LONG_TERM_PARTNER'],
      educationLevels: ['BACHELORS', 'MASTERS'],
    },
  };

  const mockPrismaVault = {
    id: mockVaultId,
    userId: mockUserId,
    dealbreakersEncrypted: 'mock-encrypted-data',
    createdAt: new Date('2026-02-06'),
    updatedAt: new Date('2026-02-06'),
  };

  function buildConfig(env: Record<string, string | undefined>): ConfigService {
    return {
      get: jest.fn((key: string, defaultValue?: string) => env[key] ?? defaultValue),
    } as unknown as ConfigService;
  }

  function buildPrismaMock() {
    return {
      vault: {
        findUnique: jest.fn(),
        upsert: jest.fn(),
        delete: jest.fn(),
      },
    };
  }

  function buildService(
    env: Record<string, string | undefined>,
    prismaMock: ReturnType<typeof buildPrismaMock> = buildPrismaMock(),
  ): VaultService {
    return new VaultService(
      prismaMock as unknown as PrismaService,
      buildConfig(env),
    );
  }

  /** Capture the ciphertext a service would persist for (userId, data). */
  async function sealWith(
    svc: VaultService,
    prismaMock: ReturnType<typeof buildPrismaMock>,
    userId: string,
    data: DealbreakersDto,
  ): Promise<string> {
    let captured = '';
    prismaMock.vault.findUnique.mockResolvedValue(null);
    prismaMock.vault.upsert.mockImplementation(async (args: { create: { dealbreakersEncrypted: string } }) => {
      captured = args.create.dealbreakersEncrypted;
      return { ...mockPrismaVault, userId, dealbreakersEncrypted: captured };
    });
    await svc.upsertVault(userId, data);
    return captured;
  }

  /** Legacy format as written by the pre-hardening service: iv(16):tag:ct, no AAD. */
  function legacySeal(secret: string, data: DealbreakersDto, authTagLength = 16): string {
    const key = crypto.scryptSync(secret, SALT, 32);
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv, { authTagLength });
    let enc = cipher.update(JSON.stringify(data), 'utf8', 'base64');
    enc += cipher.final('base64');
    return `${iv.toString('base64')}:${cipher.getAuthTag().toString('base64')}:${enc}`;
  }

  beforeEach(async () => {
    const mockConfigService = buildConfig({ VAULT_ENCRYPTION_SECRET: SECRET });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VaultService,
        { provide: PrismaService, useValue: buildPrismaMock() },
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    service = module.get<VaultService>(VaultService);
    prisma = module.get(PrismaService);
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('startup key validation', () => {
    it('throws a clear error when VAULT_ENCRYPTION_SECRET is missing', () => {
      expect(() => buildService({})).toThrow('VAULT_ENCRYPTION_SECRET environment variable is required');
    });

    it('throws a clear error when the secret is shorter than the minimum', () => {
      expect(() => buildService({ VAULT_ENCRYPTION_SECRET: 'x'.repeat(MIN_SECRET_LENGTH - 1) })).toThrow(
        /VAULT_ENCRYPTION_SECRET must be at least 32 characters/,
      );
    });

    it('throws a clear error when the previous secret is too short', () => {
      expect(() =>
        buildService({ VAULT_ENCRYPTION_SECRET: SECRET, VAULT_ENCRYPTION_SECRET_PREVIOUS: 'short' }),
      ).toThrow(/VAULT_ENCRYPTION_SECRET_PREVIOUS must be at least 32 characters/);
    });

    it('starts without a previous secret', () => {
      expect(() => buildService({ VAULT_ENCRYPTION_SECRET: SECRET })).not.toThrow();
    });
  });

  describe('getVault', () => {
    it('should return null when vault does not exist', async () => {
      (prisma.vault.findUnique as jest.Mock).mockResolvedValue(null);

      const result = await service.getVault(mockUserId);

      expect(result).toBeNull();
      expect(prisma.vault.findUnique).toHaveBeenCalledWith({
        where: { userId: mockUserId },
      });
    });

    it('should return vault with decrypted dealbreakers when vault exists', async () => {
      const encrypted = await sealWith(service, prisma as never, mockUserId, mockDealbreakers);
      (prisma.vault.findUnique as jest.Mock).mockResolvedValue({
        ...mockPrismaVault,
        dealbreakersEncrypted: encrypted,
      });

      const result = await service.getVault(mockUserId);

      expect(result?.id).toBe(mockVaultId);
      expect(result?.userId).toBe(mockUserId);
      expect(result?.dealbreakers).toEqual(mockDealbreakers);
    });
  });

  describe('upsertVault', () => {
    it('should create vault with encrypted dealbreakers', async () => {
      (prisma.vault.findUnique as jest.Mock).mockResolvedValue(null);
      (prisma.vault.upsert as jest.Mock).mockResolvedValue({
        ...mockPrismaVault,
        dealbreakersEncrypted: 'encrypted-data',
      });

      const result = await service.upsertVault(mockUserId, mockDealbreakers);

      expect(result.userId).toBe(mockUserId);
      expect(result.dealbreakers).toEqual(mockDealbreakers);
      expect(prisma.vault.upsert).toHaveBeenCalledWith({
        where: { userId: mockUserId },
        create: { userId: mockUserId, dealbreakersEncrypted: expect.any(String) },
        update: { dealbreakersEncrypted: expect.any(String) },
      });
    });

    it('writes the versioned envelope v1:<iv>:<tag>:<ct> with 12-byte IV and 16-byte tag', async () => {
      const encrypted = await sealWith(service, prisma as never, mockUserId, mockDealbreakers);
      const parts = encrypted.split(':');

      expect(parts).toHaveLength(4);
      expect(parts[0]).toBe('v1');
      expect(Buffer.from(parts[1]!, 'base64')).toHaveLength(12);
      expect(Buffer.from(parts[2]!, 'base64')).toHaveLength(16);
      expect(parts[3]).toBeTruthy();
      expect(encrypted).not.toContain('LONG_TERM');
    });

    it('uses a fresh IV for every save', async () => {
      const a = await sealWith(service, prisma as never, mockUserId, mockDealbreakers);
      const b = await sealWith(service, prisma as never, mockUserId, mockDealbreakers);
      expect(a.split(':')[1]).not.toBe(b.split(':')[1]);
    });
  });

  describe('deleteVault', () => {
    it('should delete vault when it exists', async () => {
      (prisma.vault.findUnique as jest.Mock).mockResolvedValue(mockPrismaVault);
      (prisma.vault.delete as jest.Mock).mockResolvedValue(mockPrismaVault);

      await service.deleteVault(mockUserId);

      expect(prisma.vault.delete).toHaveBeenCalledWith({ where: { userId: mockUserId } });
    });

    it('should throw NotFoundException when vault does not exist', async () => {
      (prisma.vault.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(service.deleteVault(mockUserId)).rejects.toThrow(NotFoundException);
    });

    it('does not need to decrypt, so an unreadable vault can still be erased', async () => {
      (prisma.vault.findUnique as jest.Mock).mockResolvedValue({
        ...mockPrismaVault,
        dealbreakersEncrypted: 'garbage',
      });
      (prisma.vault.delete as jest.Mock).mockResolvedValue(mockPrismaVault);

      await expect(service.deleteVault(mockUserId)).resolves.toBeUndefined();
    });
  });

  describe('hasVault', () => {
    it('should return true when vault exists', async () => {
      (prisma.vault.findUnique as jest.Mock).mockResolvedValue({ id: mockVaultId });
      expect(await service.hasVault(mockUserId)).toBe(true);
    });

    it('should return false when vault does not exist', async () => {
      (prisma.vault.findUnique as jest.Mock).mockResolvedValue(null);
      expect(await service.hasVault(mockUserId)).toBe(false);
    });
  });

  describe('encryption/decryption', () => {
    it('should encrypt and decrypt dealbreakers correctly', async () => {
      const encrypted = await sealWith(service, prisma as never, mockUserId, mockDealbreakers);
      (prisma.vault.findUnique as jest.Mock).mockResolvedValue({
        ...mockPrismaVault,
        dealbreakersEncrypted: encrypted,
      });

      const result = await service.getVault(mockUserId);

      expect(result!.dealbreakers).toEqual(mockDealbreakers);
    });
  });

  describe('finding 1: GCM auth tag length', () => {
    it('rejects a truncated tag on a v1 envelope', async () => {
      const [v, iv, tag, ct] = (await sealWith(service, prisma as never, mockUserId, mockDealbreakers)).split(':');
      const truncated = Buffer.from(tag!, 'base64').subarray(0, 8).toString('base64');
      (prisma.vault.findUnique as jest.Mock).mockResolvedValue({
        ...mockPrismaVault,
        dealbreakersEncrypted: [v, iv, truncated, ct].join(':'),
      });

      await expect(service.getVault(mockUserId)).rejects.toBeInstanceOf(VaultDecryptionException);
    });

    it('rejects a genuine legacy ciphertext sealed with an 8-byte tag', async () => {
      // Node would accept this without authTagLength; it must now be refused.
      (prisma.vault.findUnique as jest.Mock).mockResolvedValue({
        ...mockPrismaVault,
        dealbreakersEncrypted: legacySeal(SECRET, mockDealbreakers, 8),
      });

      await expect(service.getVault(mockUserId)).rejects.toBeInstanceOf(VaultDecryptionException);
    });

    it('rejects an over-long tag', async () => {
      const [v, iv, tag, ct] = (await sealWith(service, prisma as never, mockUserId, mockDealbreakers)).split(':');
      const longer = Buffer.concat([Buffer.from(tag!, 'base64'), Buffer.alloc(4)]).toString('base64');
      (prisma.vault.findUnique as jest.Mock).mockResolvedValue({
        ...mockPrismaVault,
        dealbreakersEncrypted: [v, iv, longer, ct].join(':'),
      });

      await expect(service.getVault(mockUserId)).rejects.toBeInstanceOf(VaultDecryptionException);
    });
  });

  describe('finding 2: ciphertext bound to the user (AAD)', () => {
    it("a ciphertext copied into another user's row fails to decrypt", async () => {
      const encrypted = await sealWith(service, prisma as never, mockUserId, mockDealbreakers);
      (prisma.vault.findUnique as jest.Mock).mockResolvedValue({
        ...mockPrismaVault,
        userId: otherUserId,
        dealbreakersEncrypted: encrypted,
      });

      await expect(service.getVault(otherUserId)).rejects.toBeInstanceOf(VaultDecryptionException);
    });

    it('rejects tampered ciphertext', async () => {
      const [v, iv, tag, ct] = (await sealWith(service, prisma as never, mockUserId, mockDealbreakers)).split(':');
      const bytes = Buffer.from(ct!, 'base64');
      bytes[0] = (bytes[0]! ^ 0xff) & 0xff;
      (prisma.vault.findUnique as jest.Mock).mockResolvedValue({
        ...mockPrismaVault,
        dealbreakersEncrypted: [v, iv, tag, bytes.toString('base64')].join(':'),
      });

      await expect(service.getVault(mockUserId)).rejects.toBeInstanceOf(VaultDecryptionException);
    });
  });

  describe('finding 3: key rotation and legacy compatibility', () => {
    it('decrypts a row sealed with the previous key when VAULT_ENCRYPTION_SECRET_PREVIOUS is set', async () => {
      const oldPrisma = buildPrismaMock();
      const oldSvc = buildService({ VAULT_ENCRYPTION_SECRET: OLD_SECRET }, oldPrisma);
      const sealed = await sealWith(oldSvc, oldPrisma, mockUserId, mockDealbreakers);

      const newPrisma = buildPrismaMock();
      const newSvc = buildService(
        { VAULT_ENCRYPTION_SECRET: SECRET, VAULT_ENCRYPTION_SECRET_PREVIOUS: OLD_SECRET },
        newPrisma,
      );
      newPrisma.vault.findUnique.mockResolvedValue({ ...mockPrismaVault, dealbreakersEncrypted: sealed });

      const result = await newSvc.getVault(mockUserId);
      expect(result!.dealbreakers).toEqual(mockDealbreakers);
    });

    it('cannot decrypt a previous-key row when no previous secret is configured', async () => {
      const oldPrisma = buildPrismaMock();
      const oldSvc = buildService({ VAULT_ENCRYPTION_SECRET: OLD_SECRET }, oldPrisma);
      const sealed = await sealWith(oldSvc, oldPrisma, mockUserId, mockDealbreakers);

      (prisma.vault.findUnique as jest.Mock).mockResolvedValue({ ...mockPrismaVault, dealbreakersEncrypted: sealed });

      await expect(service.getVault(mockUserId)).rejects.toBeInstanceOf(VaultDecryptionException);
    });

    it('re-encrypts a previous-key row with the current key on the next save', async () => {
      const oldPrisma = buildPrismaMock();
      const oldSvc = buildService({ VAULT_ENCRYPTION_SECRET: OLD_SECRET }, oldPrisma);
      const sealed = await sealWith(oldSvc, oldPrisma, mockUserId, mockDealbreakers);

      const newPrisma = buildPrismaMock();
      const env = { VAULT_ENCRYPTION_SECRET: SECRET, VAULT_ENCRYPTION_SECRET_PREVIOUS: OLD_SECRET };
      const newSvc = buildService(env, newPrisma);
      newPrisma.vault.findUnique.mockResolvedValue({ ...mockPrismaVault, dealbreakersEncrypted: sealed });
      let rewritten = '';
      newPrisma.vault.upsert.mockImplementation(async (args: { update: { dealbreakersEncrypted: string } }) => {
        rewritten = args.update.dealbreakersEncrypted;
        return { ...mockPrismaVault, dealbreakersEncrypted: rewritten };
      });

      await newSvc.upsertVault(mockUserId, mockDealbreakers);

      // A service that only knows the current key can now read it.
      const currentOnlyPrisma = buildPrismaMock();
      const currentOnly = buildService({ VAULT_ENCRYPTION_SECRET: SECRET }, currentOnlyPrisma);
      currentOnlyPrisma.vault.findUnique.mockResolvedValue({ ...mockPrismaVault, dealbreakersEncrypted: rewritten });
      const result = await currentOnly.getVault(mockUserId);
      expect(result!.dealbreakers).toEqual(mockDealbreakers);
      expect(rewritten.startsWith('v1:')).toBe(true);
    });

    it('decrypts a legacy-format row (no version, no AAD)', async () => {
      (prisma.vault.findUnique as jest.Mock).mockResolvedValue({
        ...mockPrismaVault,
        dealbreakersEncrypted: legacySeal(SECRET, mockDealbreakers),
      });

      const result = await service.getVault(mockUserId);

      expect(result!.dealbreakers).toEqual(mockDealbreakers);
    });

    it('decrypts a legacy-format row sealed with the previous key', async () => {
      const prismaMock = buildPrismaMock();
      const svc = buildService(
        { VAULT_ENCRYPTION_SECRET: SECRET, VAULT_ENCRYPTION_SECRET_PREVIOUS: OLD_SECRET },
        prismaMock,
      );
      prismaMock.vault.findUnique.mockResolvedValue({
        ...mockPrismaVault,
        dealbreakersEncrypted: legacySeal(OLD_SECRET, mockDealbreakers),
      });

      expect((await svc.getVault(mockUserId))!.dealbreakers).toEqual(mockDealbreakers);
    });

    it('upgrades a legacy row to the v1 envelope on the next save', async () => {
      (prisma.vault.findUnique as jest.Mock).mockResolvedValue({
        ...mockPrismaVault,
        dealbreakersEncrypted: legacySeal(SECRET, mockDealbreakers),
      });
      (prisma.vault.upsert as jest.Mock).mockImplementation(
        async (args: { update: { dealbreakersEncrypted: string } }) => ({
          ...mockPrismaVault,
          dealbreakersEncrypted: args.update.dealbreakersEncrypted,
        }),
      );

      const updated: DealbreakersDto = { physical: { minAge: 30 } };
      await service.upsertVault(mockUserId, updated);

      const written = (prisma.vault.upsert as jest.Mock).mock.calls[0][0].update.dealbreakersEncrypted as string;
      expect(written.split(':')[0]).toBe('v1');
      (prisma.vault.findUnique as jest.Mock).mockResolvedValue({ ...mockPrismaVault, dealbreakersEncrypted: written });
      expect((await service.getVault(mockUserId))!.dealbreakers).toEqual(updated);
    });
  });

  describe('finding 4: decrypt failure never silently becomes {}', () => {
    const unreadable = [
      ['wrong part count', 'only:two'],
      ['legacy-shaped garbage', 'dGVzdA==:dGVzdA==:dGVzdA=='],
      ['unknown version', 'v9:AAAA:AAAA:AAAA'],
    ] as const;

    it.each(unreadable)('getVault throws a generic 500 for %s', async (_label, stored) => {
      (prisma.vault.findUnique as jest.Mock).mockResolvedValue({ ...mockPrismaVault, dealbreakersEncrypted: stored });

      const err = await service.getVault(mockUserId).catch((e: unknown) => e);

      expect(err).toBeInstanceOf(VaultDecryptionException);
      expect((err as VaultDecryptionException).getStatus()).toBe(500);
      expect((err as VaultDecryptionException).message).toBe('Vault data could not be read');
    });

    it('upsertVault refuses to overwrite a row that fails to decrypt', async () => {
      (prisma.vault.findUnique as jest.Mock).mockResolvedValue({
        ...mockPrismaVault,
        dealbreakersEncrypted: 'dGVzdA==:dGVzdA==:dGVzdA==',
      });

      await expect(service.upsertVault(mockUserId, mockDealbreakers)).rejects.toBeInstanceOf(
        VaultDecryptionException,
      );
      expect(prisma.vault.upsert).not.toHaveBeenCalled();
    });

    it('logs the failure without plaintext or key material', async () => {
      const errorSpy = jest.spyOn(Logger.prototype, 'error');
      const sealed = await sealWith(service, prisma as never, mockUserId, mockDealbreakers);
      (prisma.vault.findUnique as jest.Mock).mockResolvedValue({
        ...mockPrismaVault,
        userId: otherUserId,
        dealbreakersEncrypted: sealed,
      });

      await service.getVault(otherUserId).catch(() => undefined);

      expect(errorSpy).toHaveBeenCalledTimes(1);
      const logged = JSON.stringify(errorSpy.mock.calls);
      expect(logged).toContain('authentication_failed');
      expect(logged).not.toContain('LONG_TERM');
      expect(logged).not.toContain(SECRET);
      expect(logged).not.toContain(sealed);
    });
  });

  describe('finding 5: DTO array limits', () => {
    const toDto = (values: Record<string, unknown>) =>
      plainToInstance(UpdateVaultDto, { dealbreakers: { values } });

    it('accepts arrays within limits', async () => {
      const errors = await validate(
        toDto({ relationshipGoals: Array(20).fill('x'.repeat(100)), educationLevels: ['PHD'] }),
      );
      expect(errors).toHaveLength(0);
    });

    it('rejects more than 20 items', async () => {
      const errors = await validate(toDto({ relationshipGoals: Array(21).fill('LONG_TERM') }));
      expect(errors.length).toBeGreaterThan(0);
    });

    it('rejects items longer than 100 characters', async () => {
      const errors = await validate(toDto({ educationLevels: ['x'.repeat(101)] }));
      expect(errors.length).toBeGreaterThan(0);
    });
  });
});
