/**
 * Soul ID Service - Unit Tests (TDD)
 *
 * Test-First Approach: Tests for Zero-Knowledge Proof verification.
 * The Soul ID verifies age/humanity on-device and only sends
 * a cryptographic "True" token to the server.
 *
 * @module Identity/SoulId
 */

import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { SoulIdService } from '../services/soul-id.service';
import { PrismaService } from '../../../common/prisma/prisma.service';

// Mock data - matches Prisma User model
const mockUser = {
  id: '123e4567-e89b-12d3-a456-426614174000',
  email: 'test@example.com',
  passwordHash: '$2b$12$hashedpassword',
  phoneNumber: '+31612345678',
  emailVerified: false,
  phoneVerified: false,
  idVerified: false,
  photoVerified: false,
  photoVerifiedPhotoId: null,
  soulIdVerified: false,
  soulIdToken: null,
  accountStatus: 'ACTIVE' as const,
  subscriptionTier: 'FREE' as const,
  subscriptionExpires: null,
  accessLevel: 'WAITLIST' as const,
  referralCode: 'ABC123XY',
  referredById: null,
  preferredCharityId: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  lastLoginAt: null,
  deletedAt: null,
  purgeStartedAt: null,
  profilePausedAt: null,
  timezone: null,
  timezoneUpdatedAt: null,
  hasPassword: true,
  tokenVersion: 0,
  readReceipts: true,
  googleSub: null,
  appleSub: null,
};

const mockChallenge = {
  id: 'challenge-123',
  userId: mockUser.id,
  challenge: 'cmFuZG9tQ3J5cHRvZ3JhcGhpY0NoYWxsZW5nZVN0cmluZw==', // 44 chars base64
  expiresAt: new Date(Date.now() + 5 * 60 * 1000), // 5 minutes
  createdAt: new Date(),
};

describe('SoulIdService', () => {
  let service: SoulIdService;
  let prisma: PrismaService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SoulIdService,
        {
          provide: PrismaService,
          useValue: {
            user: {
              findUnique: jest.fn(),
              update: jest.fn(),
            },
            soulIdChallenge: {
              create: jest.fn(),
              findUnique: jest.fn(),
              delete: jest.fn(),
            },
          },
        },
      ],
    }).compile();

    service = module.get<SoulIdService>(SoulIdService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  // ============================================
  // INITIATE VERIFICATION TESTS
  // ============================================
  describe('initiateVerification', () => {
    it('should_create_challenge_when_user_not_yet_verified', async () => {
      // Arrange
      jest.spyOn(prisma.user, 'findUnique').mockResolvedValue(mockUser);
      jest.spyOn(prisma.soulIdChallenge, 'create').mockResolvedValue(mockChallenge);

      // Act
      const result = await service.initiateVerification(mockUser.id);

      // Assert
      expect(result).toHaveProperty('challengeId');
      expect(result).toHaveProperty('challenge');
      expect(result).toHaveProperty('expiresAt');
      expect(result.challenge).toBeDefined();
    });

    it('should_generate_cryptographic_challenge_string', async () => {
      // Arrange
      jest.spyOn(prisma.user, 'findUnique').mockResolvedValue(mockUser);
      jest.spyOn(prisma.soulIdChallenge, 'create').mockResolvedValue(mockChallenge);

      // Act
      const result = await service.initiateVerification(mockUser.id);

      // Assert
      // Challenge should be a secure random string (base64 or hex)
      expect(result.challenge.length).toBeGreaterThanOrEqual(32);
    });

    it('should_set_expiration_5_minutes_from_now', async () => {
      // Arrange
      const now = Date.now();
      jest.spyOn(prisma.user, 'findUnique').mockResolvedValue(mockUser);
      jest.spyOn(prisma.soulIdChallenge, 'create').mockResolvedValue({
        ...mockChallenge,
        expiresAt: new Date(now + 5 * 60 * 1000),
      });

      // Act
      const result = await service.initiateVerification(mockUser.id);

      // Assert
      const expiresAt = new Date(result.expiresAt).getTime();
      expect(expiresAt).toBeGreaterThan(now);
      expect(expiresAt).toBeLessThanOrEqual(now + 6 * 60 * 1000);
    });

    it('should_throw_error_when_user_already_verified', async () => {
      // Arrange
      jest.spyOn(prisma.user, 'findUnique').mockResolvedValue({
        ...mockUser,
        soulIdVerified: true,
      });

      // Act & Assert
      await expect(service.initiateVerification(mockUser.id)).rejects.toThrow(BadRequestException);
    });

    it('should_throw_not_found_when_user_not_exists', async () => {
      // Arrange
      jest.spyOn(prisma.user, 'findUnique').mockResolvedValue(null);

      // Act & Assert
      await expect(service.initiateVerification('non-existent')).rejects.toThrow(NotFoundException);
    });
  });

  // ============================================
  // VERIFY PROOF TESTS
  // ============================================
  describe('verifyProof', () => {
    const verifyDto = {
      challengeId: 'challenge-123',
      proof: 'dmFsaWRQcm9vZlRva2VuMTIzNDU2Nzg5MA==', // Valid base64 format
    };

    it('should_verify_user_when_proof_valid', async () => {
      // Arrange
      jest.spyOn(prisma.soulIdChallenge, 'findUnique').mockResolvedValue(mockChallenge);
      jest.spyOn(prisma.user, 'update').mockResolvedValue({
        ...mockUser,
        soulIdVerified: true,
      });
      jest.spyOn(prisma.soulIdChallenge, 'delete').mockResolvedValue(mockChallenge);

      // Act
      const result = await service.verifyProof(mockUser.id, verifyDto);

      // Assert
      expect(result.verified).toBe(true);
    });

    it('should_return_karma_bonus_on_successful_verification', async () => {
      // Arrange
      jest.spyOn(prisma.soulIdChallenge, 'findUnique').mockResolvedValue(mockChallenge);
      jest.spyOn(prisma.user, 'update').mockResolvedValue({
        ...mockUser,
        soulIdVerified: true,
      });
      jest.spyOn(prisma.soulIdChallenge, 'delete').mockResolvedValue(mockChallenge);

      // Act
      const result = await service.verifyProof(mockUser.id, verifyDto);

      // Assert
      expect(result.karmaBonus).toBe(1.0); // +1.0 karma for Soul ID
    });

    it('should_store_proof_token_not_original_data', async () => {
      // Arrange
      jest.spyOn(prisma.soulIdChallenge, 'findUnique').mockResolvedValue(mockChallenge);
      const updateSpy = jest.spyOn(prisma.user, 'update').mockResolvedValue({
        ...mockUser,
        soulIdVerified: true,
      });
      jest.spyOn(prisma.soulIdChallenge, 'delete').mockResolvedValue(mockChallenge);

      // Act
      await service.verifyProof(mockUser.id, verifyDto);

      // Assert
      expect(updateSpy).toHaveBeenCalledWith({
        where: { id: mockUser.id },
        data: expect.objectContaining({
          soulIdVerified: true,
          soulIdToken: expect.any(String), // Only stores proof, not data
        }),
      });
    });

    it('should_throw_error_when_challenge_not_found', async () => {
      // Arrange
      jest.spyOn(prisma.soulIdChallenge, 'findUnique').mockResolvedValue(null);

      // Act & Assert
      await expect(service.verifyProof(mockUser.id, verifyDto)).rejects.toThrow(
        BadRequestException
      );
    });

    it('should_throw_error_when_challenge_expired', async () => {
      // Arrange
      jest.spyOn(prisma.soulIdChallenge, 'findUnique').mockResolvedValue({
        ...mockChallenge,
        expiresAt: new Date(Date.now() - 1000), // Already expired
      });

      // Act & Assert
      await expect(service.verifyProof(mockUser.id, verifyDto)).rejects.toThrow(
        BadRequestException
      );
    });

    it('should_throw_error_when_challenge_belongs_to_different_user', async () => {
      // Arrange
      jest.spyOn(prisma.soulIdChallenge, 'findUnique').mockResolvedValue({
        ...mockChallenge,
        userId: 'different-user-id',
      });

      // Act & Assert
      await expect(service.verifyProof(mockUser.id, verifyDto)).rejects.toThrow(
        BadRequestException
      );
    });

    it('should_throw_error_when_proof_invalid', async () => {
      // Arrange
      jest.spyOn(prisma.soulIdChallenge, 'findUnique').mockResolvedValue(mockChallenge);

      const invalidDto = {
        challengeId: 'challenge-123',
        proof: 'invalid-proof',
      };

      // Act & Assert
      await expect(service.verifyProof(mockUser.id, invalidDto)).rejects.toThrow(
        BadRequestException
      );
    });

    it('should_delete_challenge_after_successful_verification', async () => {
      // Arrange
      jest.spyOn(prisma.soulIdChallenge, 'findUnique').mockResolvedValue(mockChallenge);
      jest.spyOn(prisma.user, 'update').mockResolvedValue({
        ...mockUser,
        soulIdVerified: true,
      });
      const deleteSpy = jest
        .spyOn(prisma.soulIdChallenge, 'delete')
        .mockResolvedValue(mockChallenge);

      // Act
      await service.verifyProof(mockUser.id, verifyDto);

      // Assert
      expect(deleteSpy).toHaveBeenCalledWith({
        where: { id: verifyDto.challengeId },
      });
    });
  });

  // ============================================
  // GET VERIFICATION STATUS TESTS
  // ============================================
  describe('getVerificationStatus', () => {
    it('should_return_verified_true_when_user_verified', async () => {
      // Arrange
      jest.spyOn(prisma.user, 'findUnique').mockResolvedValue({
        ...mockUser,
        soulIdVerified: true,
      });

      // Act
      const result = await service.getVerificationStatus(mockUser.id);

      // Assert
      expect(result.verified).toBe(true);
    });

    it('should_return_verified_false_when_user_not_verified', async () => {
      // Arrange
      jest.spyOn(prisma.user, 'findUnique').mockResolvedValue(mockUser);

      // Act
      const result = await service.getVerificationStatus(mockUser.id);

      // Assert
      expect(result.verified).toBe(false);
    });

    it('should_throw_not_found_when_user_not_exists', async () => {
      // Arrange
      jest.spyOn(prisma.user, 'findUnique').mockResolvedValue(null);

      // Act & Assert
      await expect(service.getVerificationStatus('non-existent')).rejects.toThrow(
        NotFoundException
      );
    });
  });
});
