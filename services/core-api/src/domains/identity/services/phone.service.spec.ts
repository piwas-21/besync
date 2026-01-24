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
import { PhoneService } from './phone.service';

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

describe('PhoneService', () => {
  let service: PhoneService;
  let configService: ConfigService;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PhoneService,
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
});
