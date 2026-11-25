/**
 * Phone Verification Service Tests (TDD)
 *
 * Tests written FIRST following TDD methodology.
 * Uses MessageBird Verify API for WhatsApp + SMS hybrid approach.
 *
 * @module PhoneService
 */

import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PhoneService } from './phone.service';
import { PrismaService } from '../../../common/prisma/prisma.service';

// Mock MessageBird client
const mockMessageBird = {
  verify: {
    create: jest.fn(),
    verify: jest.fn(),
    read: jest.fn(),
  },
};

jest.mock('messagebird', () => {
  return jest.fn(() => mockMessageBird);
});

const mockPrisma = {
  user: {
    findFirst: jest.fn(),
    update: jest.fn(),
  },
};

describe('PhoneService', () => {
  let service: PhoneService;
  let configService: ConfigService;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PhoneService,
        { provide: PrismaService, useValue: mockPrisma },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              const config: Record<string, string> = {
                MESSAGEBIRD_API_KEY: 'test-api-key',
              };
              return config[key];
            }),
          },
        },
      ],
    }).compile();

    service = module.get<PhoneService>(PhoneService);
    configService = module.get<ConfigService>(ConfigService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('sendVerificationCode', () => {
    const testPhoneNumber = '+31612345678';

    it('should send verification code via SMS', async () => {
      const mockResponse = {
        id: 'verify-id-123',
        status: 'pending',
        recipient: testPhoneNumber,
      };
      mockMessageBird.verify.create.mockImplementation((params, callback) => {
        callback(null, mockResponse);
      });

      const result = await service.sendVerificationCode(testPhoneNumber, 'sms');

      expect(result).toEqual({
        id: 'verify-id-123',
        status: 'pending',
        channel: 'sms',
      });
      expect(mockMessageBird.verify.create).toHaveBeenCalledWith(
        expect.objectContaining({
          recipient: testPhoneNumber,
          originator: 'BeSync',
          timeout: 300,
        }),
        expect.any(Function),
      );
    });

    it('should send verification code via WhatsApp', async () => {
      const mockResponse = {
        id: 'verify-id-456',
        status: 'pending',
        recipient: testPhoneNumber,
      };
      mockMessageBird.verify.create.mockImplementation((params, callback) => {
        callback(null, mockResponse);
      });

      const result = await service.sendVerificationCode(testPhoneNumber, 'whatsapp');

      expect(result).toEqual({
        id: 'verify-id-456',
        status: 'pending',
        channel: 'whatsapp',
      });
    });

    it('should throw error when MessageBird API fails', async () => {
      mockMessageBird.verify.create.mockImplementation((params, callback) => {
        callback(new Error('API Error'), null);
      });

      await expect(service.sendVerificationCode(testPhoneNumber, 'sms')).rejects.toThrow(
        'Failed to send verification code',
      );
    });

    it('should default to SMS when channel not specified', async () => {
      const mockResponse = {
        id: 'verify-id-789',
        status: 'pending',
        recipient: testPhoneNumber,
      };
      mockMessageBird.verify.create.mockImplementation((params, callback) => {
        callback(null, mockResponse);
      });

      const result = await service.sendVerificationCode(testPhoneNumber);

      expect(result.channel).toBe('sms');
    });
  });

  describe('verifyCode', () => {
    const verificationId = 'verify-id-123';
    const validCode = '123456';

    it('should verify valid code successfully', async () => {
      const mockResponse = {
        id: verificationId,
        status: 'verified',
      };
      mockMessageBird.verify.verify.mockImplementation((id, token, callback) => {
        callback(null, mockResponse);
      });

      const result = await service.verifyCode(verificationId, validCode);

      expect(result).toEqual({
        success: true,
        status: 'verified',
      });
      expect(mockMessageBird.verify.verify).toHaveBeenCalledWith(
        verificationId,
        validCode,
        expect.any(Function),
      );
    });

    it('should reject invalid code', async () => {
      mockMessageBird.verify.verify.mockImplementation((id, token, callback) => {
        callback({ errors: [{ code: 10, description: 'token invalid' }] }, null);
      });

      const result = await service.verifyCode(verificationId, 'wrong-code');

      expect(result).toEqual({
        success: false,
        status: 'failed',
        error: 'Invalid verification code',
      });
    });

    it('should handle expired codes', async () => {
      mockMessageBird.verify.verify.mockImplementation((id, token, callback) => {
        callback({ errors: [{ code: 20, description: 'token expired' }] }, null);
      });

      const result = await service.verifyCode(verificationId, validCode);

      expect(result).toEqual({
        success: false,
        status: 'expired',
        error: 'Verification code expired',
      });
    });
  });

  describe('getVerificationStatus', () => {
    const verificationId = 'verify-id-123';

    it('should return verification status', async () => {
      const mockResponse = {
        id: verificationId,
        status: 'pending',
        recipient: '+31612345678',
      };
      mockMessageBird.verify.read.mockImplementation((id, callback) => {
        callback(null, mockResponse);
      });

      const result = await service.getVerificationStatus(verificationId);

      expect(result).toEqual({
        id: verificationId,
        status: 'pending',
      });
    });

    it('should throw error for non-existent verification', async () => {
      mockMessageBird.verify.read.mockImplementation((id, callback) => {
        callback({ errors: [{ code: 20, description: 'not found' }] }, null);
      });

      await expect(service.getVerificationStatus('invalid-id')).rejects.toThrow(
        'Verification not found',
      );
    });
  });

  // ------------------------------------------------------------------
  // OTP bound to the logged-in user (T-010)
  // ------------------------------------------------------------------
  describe('user-bound verification', () => {
    const USER = 'user-1';
    const OTHER_USER = 'user-2';
    const PHONE = '+31612345678';
    const VERIFICATION_ID = 'verify-id-123';

    const providerSends = () =>
      mockMessageBird.verify.create.mockImplementation((_p: unknown, cb: any) =>
        cb(null, { id: VERIFICATION_ID, status: 'sent' }),
      );
    const providerAccepts = () =>
      mockMessageBird.verify.verify.mockImplementation((_id: string, _code: string, cb: any) =>
        cb(null, { id: VERIFICATION_ID, status: 'verified' }),
      );
    const providerRejects = () =>
      mockMessageBird.verify.verify.mockImplementation((_id: string, _code: string, cb: any) =>
        cb({ errors: [{ code: 10, description: 'token invalid' }] }, null),
      );

    beforeEach(() => {
      mockPrisma.user.findFirst.mockResolvedValue(null);
      mockPrisma.user.update.mockResolvedValue({});
      providerSends();
    });

    it('sets phoneVerified and phoneNumber on the user who requested the code', async () => {
      providerAccepts();
      await service.requestOtp(USER, PHONE, 'sms');

      const result = await service.confirmOtp(USER, VERIFICATION_ID, '123456');

      expect(result).toEqual({ success: true, status: 'verified' });
      expect(mockPrisma.user.update).toHaveBeenCalledWith({
        where: { id: USER },
        data: { phoneVerified: true, phoneNumber: PHONE },
      });
    });

    it('refuses another user confirming someone elses code and does not call the provider', async () => {
      await service.requestOtp(USER, PHONE, 'sms');

      await expect(service.confirmOtp(OTHER_USER, VERIFICATION_ID, '123456')).rejects.toThrow(
        BadRequestException,
      );
      expect(mockMessageBird.verify.verify).not.toHaveBeenCalled();
      expect(mockPrisma.user.update).not.toHaveBeenCalled();
    });

    it('refuses a verification id that was never issued by this server', async () => {
      await expect(service.confirmOtp(USER, 'made-up', '123456')).rejects.toThrow(
        BadRequestException,
      );
      expect(mockMessageBird.verify.verify).not.toHaveBeenCalled();
    });

    it('does not mark the user verified on a wrong code, and returns the provider result', async () => {
      providerRejects();
      await service.requestOtp(USER, PHONE, 'sms');

      const result = await service.confirmOtp(USER, VERIFICATION_ID, '000000');

      expect(result).toEqual({ success: false, status: 'failed', error: 'Invalid verification code' });
      expect(mockPrisma.user.update).not.toHaveBeenCalled();
    });

    it('drops the verification after 5 wrong codes', async () => {
      providerRejects();
      await service.requestOtp(USER, PHONE, 'sms');

      for (let i = 0; i < 5; i++) {
        await service.confirmOtp(USER, VERIFICATION_ID, '000000');
      }

      await expect(service.confirmOtp(USER, VERIFICATION_ID, '123456')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('rejects with 409 when the number belongs to another user, before using up the code', async () => {
      await service.requestOtp(USER, PHONE, 'sms');
      mockPrisma.user.findFirst.mockResolvedValue({ id: OTHER_USER });

      await expect(service.confirmOtp(USER, VERIFICATION_ID, '123456')).rejects.toThrow(
        ConflictException,
      );
      expect(mockPrisma.user.findFirst).toHaveBeenCalledWith({
        where: { phoneNumber: PHONE, id: { not: USER } },
        select: { id: true },
      });
      expect(mockMessageBird.verify.verify).not.toHaveBeenCalled();
      expect(mockPrisma.user.update).not.toHaveBeenCalled();
    });

    it('maps a unique-constraint race on phone_number to 409', async () => {
      providerAccepts();
      await service.requestOtp(USER, PHONE, 'sms');
      mockPrisma.user.update.mockRejectedValue({ code: 'P2002' });

      await expect(service.confirmOtp(USER, VERIFICATION_ID, '123456')).rejects.toThrow(
        ConflictException,
      );
    });

    it('lets the code be used only once', async () => {
      providerAccepts();
      await service.requestOtp(USER, PHONE, 'sms');
      await service.confirmOtp(USER, VERIFICATION_ID, '123456');

      await expect(service.confirmOtp(USER, VERIFICATION_ID, '123456')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('expires a pending verification after 6 minutes', async () => {
      const now = jest.spyOn(Date, 'now');
      now.mockReturnValue(1_000_000);
      await service.requestOtp(USER, PHONE, 'sms');

      now.mockReturnValue(1_000_000 + 6 * 60 * 1000 + 1);
      await expect(service.confirmOtp(USER, VERIFICATION_ID, '123456')).rejects.toThrow(
        BadRequestException,
      );
      now.mockRestore();
    });

    it('turns a provider failure into 503', async () => {
      mockMessageBird.verify.create.mockImplementation((_p: unknown, cb: any) =>
        cb(new Error('boom'), null),
      );

      await expect(service.requestOtp(USER, PHONE, 'sms')).rejects.toThrow(
        ServiceUnavailableException,
      );
    });

    it('only shows verification status to the user who started it', async () => {
      mockMessageBird.verify.read.mockImplementation((_id: string, cb: any) =>
        cb(null, { id: VERIFICATION_ID, status: 'sent' }),
      );
      await service.requestOtp(USER, PHONE, 'sms');

      await expect(service.getVerificationStatusFor(USER, VERIFICATION_ID)).resolves.toEqual({
        id: VERIFICATION_ID,
        status: 'sent',
      });
      await expect(service.getVerificationStatusFor(OTHER_USER, VERIFICATION_ID)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('answers 503 when no MessageBird key is configured', async () => {
      const module = await Test.createTestingModule({
        providers: [
          PhoneService,
          { provide: PrismaService, useValue: mockPrisma },
          { provide: ConfigService, useValue: { get: jest.fn() } },
        ],
      }).compile();
      const unconfigured = module.get(PhoneService);

      await expect(unconfigured.requestOtp(USER, PHONE, 'sms')).rejects.toThrow(
        ServiceUnavailableException,
      );
      await expect(unconfigured.confirmOtp(USER, VERIFICATION_ID, '123456')).rejects.toThrow(
        ServiceUnavailableException,
      );
    });
  });
});
