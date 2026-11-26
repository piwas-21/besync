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
  BadGatewayException,
  BadRequestException,
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type * as messagebird from 'messagebird';
import type { VerifyParameter } from 'messagebird/types/verify';
import { PhoneService } from './phone.service';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { RedisService } from '../../../common/redis/redis.service';
import { RecordStoreService } from '../../../common/redis/record-store.service';
import {
  connectSecondInstance,
  createDisconnectedRedisService,
  createMockRedisService,
} from '../../../common/redis/testing/mock-redis';

// Mock MessageBird client
// Mock typed against the SDK signatures (messagebird/types), so a wrong call shape fails typecheck.
// (the callback's payload is loosened so tests can pass partial responses and SDK error bodies)
type SdkVerify = messagebird.MessageBird['verify'];
type SdkCallback = (
  err: Parameters<Parameters<SdkVerify['read']>[1]>[0] | Record<string, unknown>,
  res: Record<string, unknown> | null
) => void;
const mockMessageBird = {
  verify: {
    create: jest.fn<void, [string, VerifyParameter, SdkCallback]>(),
    verify: jest.fn<void, [string, string, SdkCallback]>(),
    read: jest.fn<void, [string, SdkCallback]>(),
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
  let redis: RedisService;

  beforeEach(async () => {
    jest.clearAllMocks();
    redis = createMockRedisService();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PhoneService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: RedisService, useValue: redis },
        RecordStoreService,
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
      mockMessageBird.verify.create.mockImplementation((_recipient, _params, callback) => {
        callback(null, mockResponse);
      });

      const result = await service.sendVerificationCode(testPhoneNumber, 'sms');

      expect(result).toEqual({
        id: 'verify-id-123',
        status: 'pending',
        channel: 'sms',
      });
      // SDK signature: create(recipient, params, callback): the number is its own argument
      expect(mockMessageBird.verify.create).toHaveBeenCalledWith(
        testPhoneNumber,
        { originator: 'BeSync', timeout: 300 },
        expect.any(Function)
      );
    });

    it('should send verification code via WhatsApp', async () => {
      const mockResponse = {
        id: 'verify-id-456',
        status: 'pending',
        recipient: testPhoneNumber,
      };
      mockMessageBird.verify.create.mockImplementation((_recipient, _params, callback) => {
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
      mockMessageBird.verify.create.mockImplementation((_recipient, _params, callback) => {
        callback(new Error('API Error'), null);
      });

      await expect(service.sendVerificationCode(testPhoneNumber, 'sms')).rejects.toThrow(
        'Failed to send verification code'
      );
    });

    it('should default to SMS when channel not specified', async () => {
      const mockResponse = {
        id: 'verify-id-789',
        status: 'pending',
        recipient: testPhoneNumber,
      };
      mockMessageBird.verify.create.mockImplementation((_recipient, _params, callback) => {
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
        expect.any(Function)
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
        'Verification not found'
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
      mockMessageBird.verify.create.mockImplementation((_r: string, _p: unknown, cb: any) =>
        cb(null, { id: VERIFICATION_ID, status: 'sent' })
      );
    const providerAccepts = () =>
      mockMessageBird.verify.verify.mockImplementation((_id: string, _code: string, cb: any) =>
        cb(null, { id: VERIFICATION_ID, status: 'verified' })
      );
    const providerRejects = () =>
      mockMessageBird.verify.verify.mockImplementation((_id: string, _code: string, cb: any) =>
        cb({ errors: [{ code: 10, description: 'token invalid' }] }, null)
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
        BadRequestException
      );
      expect(mockMessageBird.verify.verify).not.toHaveBeenCalled();
      expect(mockPrisma.user.update).not.toHaveBeenCalled();
    });

    it('refuses a verification id that was never issued by this server', async () => {
      await expect(service.confirmOtp(USER, 'made-up', '123456')).rejects.toThrow(
        BadRequestException
      );
      expect(mockMessageBird.verify.verify).not.toHaveBeenCalled();
    });

    it('does not mark the user verified on a wrong code, and returns the provider result', async () => {
      providerRejects();
      await service.requestOtp(USER, PHONE, 'sms');

      const result = await service.confirmOtp(USER, VERIFICATION_ID, '000000');

      expect(result).toEqual({
        success: false,
        status: 'failed',
        error: 'Invalid verification code',
      });
      expect(mockPrisma.user.update).not.toHaveBeenCalled();
    });

    it('drops the verification after 5 wrong codes', async () => {
      providerRejects();
      await service.requestOtp(USER, PHONE, 'sms');

      for (let i = 0; i < 5; i++) {
        await service.confirmOtp(USER, VERIFICATION_ID, '000000');
      }

      await expect(service.confirmOtp(USER, VERIFICATION_ID, '123456')).rejects.toThrow(
        BadRequestException
      );
    });

    it('20 parallel wrong guesses reach the provider at most 5 times', async () => {
      // the provider answers asynchronously, so all 20 calls overlap
      mockMessageBird.verify.verify.mockImplementation((_id: string, _code: string, cb: any) =>
        setImmediate(() => cb({ errors: [{ code: 10, description: 'token invalid' }] }, null))
      );
      await service.requestOtp(USER, PHONE, 'sms');

      const results = await Promise.allSettled(
        Array.from({ length: 20 }, (_, i) =>
          service.confirmOtp(USER, VERIFICATION_ID, String(100000 + i))
        )
      );

      expect(mockMessageBird.verify.verify).toHaveBeenCalledTimes(5);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(5);
      const rejected = results.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];
      expect(rejected).toHaveLength(15);
      expect(rejected.every((r) => r.reason instanceof BadRequestException)).toBe(true);
      // and the verification is gone
      await expect(service.confirmOtp(USER, VERIFICATION_ID, '123456')).rejects.toThrow(
        BadRequestException
      );
    });

    it('does not touch the database or the provider once the attempt cap is hit', async () => {
      providerRejects();
      await service.requestOtp(USER, PHONE, 'sms');
      for (let i = 0; i < 5; i++) {
        await service.confirmOtp(USER, VERIFICATION_ID, '000000');
      }
      mockPrisma.user.findFirst.mockClear();
      mockMessageBird.verify.verify.mockClear();

      await expect(service.confirmOtp(USER, VERIFICATION_ID, '123456')).rejects.toThrow(
        'Request a new code'
      );
      expect(mockPrisma.user.findFirst).not.toHaveBeenCalled();
      expect(mockMessageBird.verify.verify).not.toHaveBeenCalled();
    });

    it('a late failing guess does not bring back a verification that a success already removed', async () => {
      const pendingCallbacks: Array<() => void> = [];
      // first call (wrong code) is held back, second (right code) answers at once
      mockMessageBird.verify.verify
        .mockImplementationOnce((_id: string, _code: string, cb: any) =>
          pendingCallbacks.push(() =>
            cb({ errors: [{ code: 10, description: 'token invalid' }] }, null)
          )
        )
        .mockImplementationOnce((_id: string, _code: string, cb: any) =>
          cb(null, { id: VERIFICATION_ID, status: 'verified' })
        );
      await service.requestOtp(USER, PHONE, 'sms');

      const slowWrong = service.confirmOtp(USER, VERIFICATION_ID, '000000');
      await new Promise((r) => setImmediate(r)); // first call is now waiting on the provider
      await expect(service.confirmOtp(USER, VERIFICATION_ID, '123456')).resolves.toMatchObject({
        success: true,
      });
      pendingCallbacks.forEach((release) => release());
      await slowWrong;

      mockMessageBird.verify.verify.mockClear();
      await expect(service.confirmOtp(USER, VERIFICATION_ID, '123456')).rejects.toThrow(
        BadRequestException
      );
      expect(mockMessageBird.verify.verify).not.toHaveBeenCalled();
    });

    it('rejects with 409 when the number belongs to another user, before using up the code', async () => {
      await service.requestOtp(USER, PHONE, 'sms');
      mockPrisma.user.findFirst.mockResolvedValue({ id: OTHER_USER });

      await expect(service.confirmOtp(USER, VERIFICATION_ID, '123456')).rejects.toThrow(
        ConflictException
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
        ConflictException
      );
    });

    it('lets the code be used only once', async () => {
      providerAccepts();
      await service.requestOtp(USER, PHONE, 'sms');
      await service.confirmOtp(USER, VERIFICATION_ID, '123456');

      await expect(service.confirmOtp(USER, VERIFICATION_ID, '123456')).rejects.toThrow(
        BadRequestException
      );
    });

    it('expires a pending verification after 6 minutes', async () => {
      const now = jest.spyOn(Date, 'now');
      now.mockReturnValue(1_000_000);
      await service.requestOtp(USER, PHONE, 'sms');

      now.mockReturnValue(1_000_000 + 6 * 60 * 1000 + 1);
      await expect(service.confirmOtp(USER, VERIFICATION_ID, '123456')).rejects.toThrow(
        BadRequestException
      );
      now.mockRestore();
    });

    it('turns an explicit provider error response into 503', async () => {
      mockMessageBird.verify.create.mockImplementation((_r: string, _p: unknown, cb: any) =>
        cb({ errors: [{ code: 2, description: 'rejected' }] }, null)
      );

      await expect(service.requestOtp(USER, PHONE, 'sms')).rejects.toThrow(
        ServiceUnavailableException
      );
    });

    it('turns a provider HTTP 503 into 503', async () => {
      mockMessageBird.verify.create.mockImplementation((_r: string, _p: unknown, cb: any) =>
        cb(Object.assign(new Error('unavailable'), { statusCode: 503 }), null)
      );

      await expect(service.requestOtp(USER, PHONE, 'sms')).rejects.toThrow(
        ServiceUnavailableException
      );
    });

    it('turns a timeout / unknown error into 502 (ambiguous, never 503)', async () => {
      mockMessageBird.verify.create.mockImplementation((_r: string, _p: unknown, cb: any) =>
        cb(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' }), null)
      );

      const result = service.requestOtp(USER, PHONE, 'sms');
      await expect(result).rejects.toThrow(BadGatewayException);
      await expect(result).rejects.not.toBeInstanceOf(ServiceUnavailableException);
    });

    it('only shows verification status to the user who started it', async () => {
      mockMessageBird.verify.read.mockImplementation((_id: string, cb: any) =>
        cb(null, { id: VERIFICATION_ID, status: 'sent' })
      );
      await service.requestOtp(USER, PHONE, 'sms');

      await expect(service.getVerificationStatusFor(USER, VERIFICATION_ID)).resolves.toEqual({
        id: VERIFICATION_ID,
        status: 'sent',
      });
      await expect(service.getVerificationStatusFor(OTHER_USER, VERIFICATION_ID)).rejects.toThrow(
        NotFoundException
      );
    });

    it('answers 503 when no MessageBird key is configured', async () => {
      const module = await Test.createTestingModule({
        providers: [
          PhoneService,
          { provide: PrismaService, useValue: mockPrisma },
          { provide: RedisService, useValue: redis },
          RecordStoreService,
          { provide: ConfigService, useValue: { get: jest.fn() } },
        ],
      }).compile();
      const unconfigured = module.get(PhoneService);

      await expect(unconfigured.requestOtp(USER, PHONE, 'sms')).rejects.toThrow(
        ServiceUnavailableException
      );
      await expect(unconfigured.confirmOtp(USER, VERIFICATION_ID, '123456')).rejects.toThrow(
        ServiceUnavailableException
      );
    });

    // ----------------------------------------------------------------
    // Several API instances (T-012): state lives in Redis, not in the process
    // ----------------------------------------------------------------
    describe('with two instances on one Redis', () => {
      const buildInstance = (redisService: RedisService) =>
        new PhoneService(
          {
            get: (key: string) => (key === 'MESSAGEBIRD_API_KEY' ? 'test-api-key' : undefined),
          } as any,
          mockPrisma as any,
          new RecordStoreService(redisService)
        );
      let instanceA: PhoneService;
      let instanceB: PhoneService;

      beforeEach(() => {
        const redisA = createMockRedisService();
        instanceA = buildInstance(redisA);
        instanceB = buildInstance(connectSecondInstance(redisA));
      });

      it('a code requested on instance A can be confirmed on instance B', async () => {
        providerAccepts();
        await instanceA.requestOtp(USER, PHONE, 'sms');

        await expect(instanceB.confirmOtp(USER, VERIFICATION_ID, '123456')).resolves.toEqual({
          success: true,
          status: 'verified',
        });
        expect(mockPrisma.user.update).toHaveBeenCalledWith({
          where: { id: USER },
          data: { phoneVerified: true, phoneNumber: PHONE },
        });
      });

      it('instance B refuses another user, and the status check sees the binding too', async () => {
        mockMessageBird.verify.read.mockImplementation((_id: string, cb: any) =>
          cb(null, { id: VERIFICATION_ID, status: 'sent' })
        );
        await instanceA.requestOtp(USER, PHONE, 'sms');

        await expect(instanceB.confirmOtp(OTHER_USER, VERIFICATION_ID, '123456')).rejects.toThrow(
          BadRequestException
        );
        await expect(instanceB.getVerificationStatusFor(USER, VERIFICATION_ID)).resolves.toEqual({
          id: VERIFICATION_ID,
          status: 'sent',
        });
        await expect(
          instanceB.getVerificationStatusFor(OTHER_USER, VERIFICATION_ID)
        ).rejects.toThrow(NotFoundException);
      });

      it('a stranger guessing the id does not burn the owners attempts', async () => {
        providerRejects();
        await instanceA.requestOtp(USER, PHONE, 'sms');

        for (let i = 0; i < 10; i++) {
          await expect(instanceB.confirmOtp(OTHER_USER, VERIFICATION_ID, '000000')).rejects.toThrow(
            BadRequestException
          );
        }

        // the owner still has all 5 attempts
        for (let i = 0; i < 5; i++) {
          await expect(
            instanceA.confirmOtp(USER, VERIFICATION_ID, '000000')
          ).resolves.toMatchObject({
            success: false,
          });
        }
      });

      it('20 parallel wrong guesses spread over BOTH instances reach the provider exactly 5 times', async () => {
        mockMessageBird.verify.verify.mockImplementation((_id: string, _code: string, cb: any) =>
          setImmediate(() => cb({ errors: [{ code: 10, description: 'token invalid' }] }, null))
        );
        await instanceA.requestOtp(USER, PHONE, 'sms');

        const results = await Promise.allSettled(
          Array.from({ length: 20 }, (_, i) =>
            (i % 2 === 0 ? instanceA : instanceB).confirmOtp(
              USER,
              VERIFICATION_ID,
              String(100000 + i)
            )
          )
        );

        expect(mockMessageBird.verify.verify).toHaveBeenCalledTimes(5);
        expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(5);
        const rejected = results.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];
        expect(rejected).toHaveLength(15);
        expect(rejected.every((r) => r.reason instanceof BadRequestException)).toBe(true);
        // and the verification is gone for both instances
        await expect(instanceA.confirmOtp(USER, VERIFICATION_ID, '123456')).rejects.toThrow(
          BadRequestException
        );
        await expect(instanceB.confirmOtp(USER, VERIFICATION_ID, '123456')).rejects.toThrow(
          BadRequestException
        );
      });

      it('a success on one instance consumes the code for the other', async () => {
        providerAccepts();
        await instanceA.requestOtp(USER, PHONE, 'sms');
        await instanceA.confirmOtp(USER, VERIFICATION_ID, '123456');
        mockMessageBird.verify.verify.mockClear();

        await expect(instanceB.confirmOtp(USER, VERIFICATION_ID, '123456')).rejects.toThrow(
          BadRequestException
        );
        expect(mockMessageBird.verify.verify).not.toHaveBeenCalled();
      });

      it('the binding is stored with a TTL in Redis (no state left in the process)', async () => {
        await instanceA.requestOtp(USER, PHONE, 'sms');

        const client = (instanceA as any).records.redis.getClient();
        expect(await client.hgetall(`phone:otp:${VERIFICATION_ID}`)).toEqual({
          userId: USER,
          phoneNumber: PHONE,
          attempts: '0',
        });
        const ttlMs = await client.pttl(`phone:otp:${VERIFICATION_ID}`);
        expect(ttlMs).toBeGreaterThan(5 * 60 * 1000);
        expect(ttlMs).toBeLessThanOrEqual(6 * 60 * 1000);
      });
    });

    it('still works on a single instance without Redis (in-process fallback)', async () => {
      providerAccepts();
      const local = new PhoneService(
        { get: () => 'test-api-key' } as any,
        mockPrisma as any,
        new RecordStoreService(createDisconnectedRedisService())
      );
      await local.requestOtp(USER, PHONE, 'sms');

      await expect(local.confirmOtp(USER, VERIFICATION_ID, '123456')).resolves.toMatchObject({
        success: true,
      });
      await expect(local.confirmOtp(USER, VERIFICATION_ID, '123456')).rejects.toThrow(
        BadRequestException
      );
    });
  });
});
