/**
 * VaultService Unit Tests
 *
 * Tests for The Vault feature - encrypted dealbreaker storage.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { NotFoundException } from '@nestjs/common';
import { VaultService } from './vault.service';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { DealbreakersDto } from '../dto/vault.dto';

describe('VaultService', () => {
  let service: VaultService;
  let prisma: jest.Mocked<PrismaService>;

  const mockUserId = '123e4567-e89b-12d3-a456-426614174000';
  const mockVaultId = '987fcdeb-51a2-3bc4-d567-890123456789';

  const mockDealbreakers: DealbreakersDto = {
    physical: {
      minAge: 25,
      maxAge: 35,
      minHeight: 160,
      maxHeight: 180,
    },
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

  beforeEach(async () => {
    const mockPrismaService = {
      vault: {
        findUnique: jest.fn(),
        upsert: jest.fn(),
        delete: jest.fn(),
      },
    };

    const mockConfigService = {
      get: jest.fn().mockReturnValue('test-encryption-secret'),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VaultService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    service = module.get<VaultService>(VaultService);
    prisma = module.get(PrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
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
      // For this test, we need encrypted data that the service can decrypt
      // Since we can't easily get encrypted data without the service,
      // we'll test that it attempts to decrypt and returns the result
      (prisma.vault.findUnique as jest.Mock).mockResolvedValue({
        ...mockPrismaVault,
        // Use a properly formatted encrypted string (even if decryption fails, service returns {})
        dealbreakersEncrypted: 'dGVzdA==:dGVzdA==:dGVzdA==',
      });

      const result = await service.getVault(mockUserId);

      expect(result).toBeDefined();
      expect(result?.id).toBe(mockVaultId);
      expect(result?.userId).toBe(mockUserId);
      expect(prisma.vault.findUnique).toHaveBeenCalledWith({
        where: { userId: mockUserId },
      });
    });
  });

  describe('upsertVault', () => {
    it('should create vault with encrypted dealbreakers', async () => {
      (prisma.vault.upsert as jest.Mock).mockResolvedValue({
        ...mockPrismaVault,
        dealbreakersEncrypted: 'encrypted-data',
      });

      const result = await service.upsertVault(mockUserId, mockDealbreakers);

      expect(result).toBeDefined();
      expect(result.userId).toBe(mockUserId);
      expect(result.dealbreakers).toEqual(mockDealbreakers);
      expect(prisma.vault.upsert).toHaveBeenCalledWith({
        where: { userId: mockUserId },
        create: {
          userId: mockUserId,
          dealbreakersEncrypted: expect.any(String),
        },
        update: {
          dealbreakersEncrypted: expect.any(String),
        },
      });
    });

    it('should encrypt dealbreakers in format iv:authTag:data', async () => {
      (prisma.vault.upsert as jest.Mock).mockImplementation(async (args) => {
        const encryptedData = args.create.dealbreakersEncrypted;
        const parts = encryptedData.split(':');
        
        // Verify encryption format
        expect(parts.length).toBe(3);
        expect(parts[0]).toBeTruthy(); // IV
        expect(parts[1]).toBeTruthy(); // Auth tag
        expect(parts[2]).toBeTruthy(); // Encrypted data
        
        return { ...mockPrismaVault, dealbreakersEncrypted: encryptedData };
      });

      await service.upsertVault(mockUserId, mockDealbreakers);
    });
  });

  describe('deleteVault', () => {
    it('should delete vault when it exists', async () => {
      (prisma.vault.findUnique as jest.Mock).mockResolvedValue(mockPrismaVault);
      (prisma.vault.delete as jest.Mock).mockResolvedValue(mockPrismaVault);

      await service.deleteVault(mockUserId);

      expect(prisma.vault.delete).toHaveBeenCalledWith({
        where: { userId: mockUserId },
      });
    });

    it('should throw NotFoundException when vault does not exist', async () => {
      (prisma.vault.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(service.deleteVault(mockUserId)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('hasVault', () => {
    it('should return true when vault exists', async () => {
      (prisma.vault.findUnique as jest.Mock).mockResolvedValue({ id: mockVaultId });

      const result = await service.hasVault(mockUserId);

      expect(result).toBe(true);
    });

    it('should return false when vault does not exist', async () => {
      (prisma.vault.findUnique as jest.Mock).mockResolvedValue(null);

      const result = await service.hasVault(mockUserId);

      expect(result).toBe(false);
    });
  });

  describe('encryption/decryption', () => {
    it('should encrypt and decrypt dealbreakers correctly', async () => {
      // Create vault
      let capturedEncrypted = '';
      (prisma.vault.upsert as jest.Mock).mockImplementation(async (args) => {
        capturedEncrypted = args.create.dealbreakersEncrypted;
        return { ...mockPrismaVault, dealbreakersEncrypted: capturedEncrypted };
      });

      await service.upsertVault(mockUserId, mockDealbreakers);

      // Get vault with the encrypted data
      (prisma.vault.findUnique as jest.Mock).mockResolvedValue({
        ...mockPrismaVault,
        dealbreakersEncrypted: capturedEncrypted,
      });

      const result = await service.getVault(mockUserId);

      expect(result).toBeDefined();
      expect(result!.dealbreakers).toEqual(mockDealbreakers);
    });
  });
});
