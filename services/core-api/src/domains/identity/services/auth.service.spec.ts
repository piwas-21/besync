/**
 * Auth Service - Unit Tests (TDD)
 *
 * Test-First Approach: These tests are written BEFORE implementation.
 * They should FAIL initially, then pass as we implement the service.
 *
 * @module Identity/Auth
 */

import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import {
  ConflictException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { AuthService } from '../services/auth.service';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { EmailService } from '../services/email.service';
import { TokenBlacklistService } from '../../../common/redis/token-blacklist.service';

// Mock google-auth-library
jest.mock('google-auth-library', () => ({
  OAuth2Client: jest.fn().mockImplementation(() => ({
    verifyIdToken: jest.fn().mockResolvedValue({
      getPayload: () => ({
        email: 'google@example.com',
        name: 'Google User',
        given_name: 'Google',
      }),
    }),
  })),
}));

// Mock apple-signin-auth
jest.mock('apple-signin-auth', () => ({
  verifyIdToken: jest.fn().mockResolvedValue({
    email: 'apple@example.com',
    sub: 'apple-user-id-123',
  }),
}));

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
};

// Mock EmailService
const mockEmailService = {
  sendVerificationEmail: jest.fn().mockResolvedValue(true),
  sendPasswordResetEmail: jest.fn().mockResolvedValue(true),
};

describe('AuthService', () => {
  let service: AuthService;
  let prisma: PrismaService;
  let jwtService: JwtService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: PrismaService,
          useValue: {
            user: {
              findUnique: jest.fn(),
              create: jest.fn(),
              update: jest.fn(),
            },
            photo: {
              findFirst: jest.fn(),
            },
            emailVerificationToken: {
              findUnique: jest.fn(),
              findFirst: jest.fn(),
              create: jest.fn(),
              delete: jest.fn(),
              deleteMany: jest.fn(),
            },
            passwordResetToken: {
              findUnique: jest.fn(),
              findFirst: jest.fn(),
              create: jest.fn(),
              delete: jest.fn(),
              deleteMany: jest.fn(),
            },
          },
        },
        {
          provide: JwtService,
          useValue: {
            sign: jest.fn().mockReturnValue('mock-jwt-token'),
          },
        },
        {
          provide: EmailService,
          useValue: mockEmailService,
        },
        {
          provide: TokenBlacklistService,
          useValue: {
            blacklistToken: jest.fn().mockResolvedValue(undefined),
            isBlacklisted: jest.fn().mockResolvedValue(false),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, defaultValue?: string) => {
              const config: Record<string, string> = {
                GOOGLE_CLIENT_ID: 'test-google-client-id',
                APPLE_CLIENT_ID: 'test-apple-client-id',
              };
              return config[key] || defaultValue || '';
            }),
          },
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    prisma = module.get<PrismaService>(PrismaService);
    jwtService = module.get<JwtService>(JwtService);
  });

  // ============================================
  // REGISTER TESTS
  // ============================================
  describe('register', () => {
    const registerDto = {
      email: 'newuser@example.com',
      password: 'SecureP@ss123',
      phoneNumber: '+31698765432',
    };

    it('should_create_user_when_email_not_exists', async () => {
      // Arrange
      jest.spyOn(prisma.user, 'findUnique').mockResolvedValue(null);
      jest.spyOn(prisma.user, 'create').mockResolvedValue({
        ...mockUser,
        email: registerDto.email,
      });

      // Act
      const result = await service.register(registerDto);

      // Assert
      expect(result).toHaveProperty('user');
      expect(result).toHaveProperty('token');
      expect(result.user.email).toBe(registerDto.email);
      expect(result.user).not.toHaveProperty('passwordHash');
    });

    it('should_throw_conflict_when_email_already_exists', async () => {
      // Arrange
      jest.spyOn(prisma.user, 'findUnique').mockResolvedValue(mockUser);

      // Act & Assert
      await expect(service.register(registerDto)).rejects.toThrow(
        ConflictException,
      );
    });

    it('should_hash_password_before_storing', async () => {
      // Arrange
      jest.spyOn(prisma.user, 'findUnique').mockResolvedValue(null);
      const createSpy = jest.spyOn(prisma.user, 'create').mockResolvedValue(mockUser);

      // Act
      await service.register(registerDto);

      // Assert
      const createCall = createSpy.mock.calls[0]![0] as { data: { passwordHash: string } };
      expect(createCall.data.passwordHash).not.toBe(registerDto.password);
      expect(createCall.data.passwordHash).toMatch(/^\$2[aby]\$/); // bcrypt pattern
    });

    it('should_return_jwt_token_on_successful_registration', async () => {
      // Arrange
      jest.spyOn(prisma.user, 'findUnique').mockResolvedValue(null);
      jest.spyOn(prisma.user, 'create').mockResolvedValue(mockUser);

      // Act
      const result = await service.register(registerDto);

      // Assert
      expect(result.token).toBeDefined();
      expect(jwtService.sign).toHaveBeenCalledWith(expect.objectContaining({ sub: mockUser.id }));
    });
  });

  // ============================================
  // LOGIN TESTS
  // ============================================
  describe('login', () => {
    const loginDto = {
      email: 'test@example.com',
      password: 'SecureP@ss123',
    };

    it('should_return_user_and_token_when_credentials_valid', async () => {
      // Arrange
      const hashedPassword = await bcrypt.hash(loginDto.password, 12);
      jest.spyOn(prisma.user, 'findUnique').mockResolvedValue({
        ...mockUser,
        passwordHash: hashedPassword,
      });
      jest.spyOn(prisma.user, 'update').mockResolvedValue(mockUser);

      // Act
      const result = await service.login(loginDto);

      // Assert
      expect(result).toHaveProperty('user');
      expect(result).toHaveProperty('token');
      expect(result.user.email).toBe(loginDto.email);
    });

    it.each(['SUSPENDED', 'BANNED', 'DELETED'] as const)(
      'should_reject_login_when_account_is_%s',
      async (accountStatus) => {
        const hashedPassword = await bcrypt.hash(loginDto.password, 12);
        jest.spyOn(prisma.user, 'findUnique').mockResolvedValue({
          ...mockUser,
          passwordHash: hashedPassword,
          accountStatus,
        });
        const updateSpy = jest.spyOn(prisma.user, 'update');
        updateSpy.mockClear();

        await expect(service.login(loginDto)).rejects.toThrow(
          ForbiddenException,
        );
        expect(updateSpy).not.toHaveBeenCalled();
      },
    );

    it('should_throw_unauthorized_when_user_not_found', async () => {
      // Arrange
      jest.spyOn(prisma.user, 'findUnique').mockResolvedValue(null);

      // Act & Assert
      await expect(service.login(loginDto)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should_throw_unauthorized_when_password_invalid', async () => {
      // Arrange
      const wrongHashedPassword = await bcrypt.hash('wrongpassword', 12);
      jest.spyOn(prisma.user, 'findUnique').mockResolvedValue({
        ...mockUser,
        passwordHash: wrongHashedPassword,
      });

      // Act & Assert
      await expect(service.login(loginDto)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should_update_last_login_timestamp', async () => {
      // Arrange
      const hashedPassword = await bcrypt.hash(loginDto.password, 12);
      jest.spyOn(prisma.user, 'findUnique').mockResolvedValue({
        ...mockUser,
        passwordHash: hashedPassword,
      });
      const updateSpy = jest.spyOn(prisma.user, 'update').mockResolvedValue(mockUser);

      // Act
      await service.login(loginDto);

      // Assert
      expect(updateSpy).toHaveBeenCalledWith({
        where: { id: mockUser.id },
        data: { lastLoginAt: expect.any(Date) },
      });
    });

    it('should_not_return_password_hash_in_response', async () => {
      // Arrange
      const hashedPassword = await bcrypt.hash(loginDto.password, 12);
      jest.spyOn(prisma.user, 'findUnique').mockResolvedValue({
        ...mockUser,
        passwordHash: hashedPassword,
      });
      jest.spyOn(prisma.user, 'update').mockResolvedValue(mockUser);

      // Act
      const result = await service.login(loginDto);

      // Assert
      expect(result.user).not.toHaveProperty('passwordHash');
    });
  });

  // ============================================
  // REFRESH TOKEN TESTS
  // ============================================
  describe('refreshToken', () => {
    it('should_return_new_token_when_user_exists', async () => {
      // Arrange
      jest.spyOn(prisma.user, 'findUnique').mockResolvedValue(mockUser);

      // Act
      const result = await service.refreshToken(mockUser.id);

      // Assert
      expect(result).toHaveProperty('token');
      expect(jwtService.sign).toHaveBeenCalledWith(expect.objectContaining({ sub: mockUser.id }));
    });

    it('should_throw_unauthorized_when_user_not_found', async () => {
      // Arrange
      jest.spyOn(prisma.user, 'findUnique').mockResolvedValue(null);

      // Act & Assert
      await expect(service.refreshToken('non-existent-id')).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  // ============================================
  // GET CURRENT USER TESTS
  // ============================================
  describe('getCurrentUser', () => {
    it('should_return_user_with_profile_when_exists', async () => {
      // Arrange
      const userWithProfile = {
        ...mockUser,
        profile: {
          id: 'profile-id',
          displayName: 'Test User',
          datingMode: 'OPEN_TO_EITHER',
        },
      };
      jest.spyOn(prisma.user, 'findUnique').mockResolvedValue(userWithProfile);

      // Act
      const result = await service.getCurrentUser(mockUser.id);

      // Assert
      expect(result).toHaveProperty('profile');
      expect(result.profile.displayName).toBe('Test User');
    });

    it('should_throw_unauthorized_when_user_not_found', async () => {
      // Arrange
      jest.spyOn(prisma.user, 'findUnique').mockResolvedValue(null);

      // Act & Assert
      await expect(service.getCurrentUser('non-existent-id')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    describe('photoVerified is derived from the lead photo', () => {
      const verifiedUser = { ...mockUser, photoVerified: true, photoVerifiedPhotoId: 'photo-1' };

      it('is true while the verified photo is the lead, and the internal id is not exposed', async () => {
        jest.spyOn(prisma.user, 'findUnique').mockResolvedValue(verifiedUser);
        (prisma as any).photo.findFirst.mockResolvedValue({ id: 'photo-1', url: 'u' });

        const result: any = await service.getCurrentUser(mockUser.id);

        expect(result.photoVerified).toBe(true);
        expect(result).not.toHaveProperty('photoVerifiedPhotoId');
        expect(result).not.toHaveProperty('passwordHash');
      });

      it('is false when another photo leads now, although the stored flag is still set', async () => {
        jest.spyOn(prisma.user, 'findUnique').mockResolvedValue(verifiedUser);
        (prisma as any).photo.findFirst.mockResolvedValue({ id: 'stolen', url: 'u' });

        const result: any = await service.getCurrentUser(mockUser.id);

        expect(result.photoVerified).toBe(false);
      });

      it('is false for a pre-migration row (flag set, no verified photo id)', async () => {
        jest
          .spyOn(prisma.user, 'findUnique')
          .mockResolvedValue({ ...verifiedUser, photoVerifiedPhotoId: null });
        (prisma as any).photo.findFirst.mockResolvedValue({ id: 'photo-1', url: 'u' });

        const result: any = await service.getCurrentUser(mockUser.id);

        expect(result.photoVerified).toBe(false);
      });
    });
  });

  // ============================================
  // LOGOUT TESTS
  // ============================================
  describe('logout', () => {
    it('should_return_success_message', async () => {
      // Act
      const result = await service.logout(mockUser.id);

      // Assert
      expect(result).toEqual({
        success: true,
        message: 'Logged out successfully',
      });
    });

    // TODO: Test token invalidation in Redis when implemented
  });
});
