/**
 * GDPR Controller - Unit Tests
 *
 * R4: Tests for GDPR compliance endpoints (Art. 7, 15, 17, 20).
 */

import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import { GdprController, DELETE_ACCOUNT_RATE_LIMIT } from './gdpr.controller';
import { Reflector } from '@nestjs/core';
import { ThrottlerException } from '@nestjs/throttler';
import { UserThrottlerGuard } from '../../safety/guards/user-throttler.guard';
import { RedisService } from '../../../common/redis/redis.service';
import { SlidingWindowService } from '../../../common/redis/sliding-window.service';
import {
  connectSecondInstance,
  createMockRedisService,
} from '../../../common/redis/testing/mock-redis';
import { GdprService } from '../services/gdpr.service';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';

const mockGdprService = {
  getUserData: jest.fn(),
  requestDataExport: jest.fn(),
  recordConsent: jest.fn(),
  getConsent: jest.fn(),
  requestAccountDeletion: jest.fn(),
};

const mockReq = {
  user: { sub: 'user-123', email: 'test@besync.app' },
};

describe('GdprController', () => {
  let controller: GdprController;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [GdprController],
      providers: [
        { provide: GdprService, useValue: mockGdprService },
        { provide: RedisService, useFactory: () => createMockRedisService() },
        SlidingWindowService,
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<GdprController>(GdprController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('getPersonalData (Art. 15)', () => {
    it('should return all user data', async () => {
      const expected = {
        exportedAt: '2026-02-07',
        user: { id: 'user-123', email: 'test@besync.app' },
        profile: { displayName: 'Test User' },
        interactions: { sentLikes: [], receivedLikes: [], blockedUsers: [] },
        photos: [],
      };
      mockGdprService.getUserData.mockResolvedValue(expected);

      const result = await controller.getPersonalData(mockReq as any);

      expect(mockGdprService.getUserData).toHaveBeenCalledWith('user-123');
      expect(result).toEqual(expected);
    });
  });

  describe('requestExport (Art. 20)', () => {
    it('should queue a data export', async () => {
      const expected = {
        requestId: 'export_user-123_1234567890',
        status: 'QUEUED',
        estimatedReadyAt: new Date(),
      };
      mockGdprService.requestDataExport.mockResolvedValue(expected);

      const result = await controller.requestExport(mockReq as any);

      expect(mockGdprService.requestDataExport).toHaveBeenCalledWith('user-123');
      expect(result.status).toBe('QUEUED');
    });
  });

  describe('recordConsent (Art. 7)', () => {
    const consentDto = {
      privacyPolicy: true,
      termsOfService: true,
      dataProcessing: true,
      marketingEmails: false,
    };

    it('should record consent for the signed-in user', async () => {
      const expected = { success: true, consentedAt: new Date() };
      mockGdprService.recordConsent.mockResolvedValue(expected);

      const result = await controller.recordConsent(mockReq as any, consentDto as any);

      expect(mockGdprService.recordConsent).toHaveBeenCalledWith('user-123', consentDto);
      expect(result.success).toBe(true);
    });

    it('should handle missing marketing consent', async () => {
      const minimalConsent = {
        privacyPolicy: true,
        termsOfService: true,
        dataProcessing: true,
      };
      mockGdprService.recordConsent.mockResolvedValue({ success: true, consentedAt: new Date() });

      await controller.recordConsent(mockReq as any, minimalConsent as any);

      expect(mockGdprService.recordConsent).toHaveBeenCalledWith('user-123', minimalConsent);
    });
  });

  describe('getConsent (Art. 7)', () => {
    it('returns the latest stored consent of the signed-in user', async () => {
      const state = {
        privacyPolicy: { granted: true, version: '2026-11', recordedAt: new Date() },
      };
      mockGdprService.getConsent.mockResolvedValue(state);

      const result = await controller.getConsent(mockReq as any);

      expect(mockGdprService.getConsent).toHaveBeenCalledWith('user-123');
      expect(result).toBe(state);
    });
  });

  describe('requestDeletion (Art. 17)', () => {
    it('should schedule account deletion', async () => {
      const expected = {
        success: true,
        scheduledAt: new Date(),
        completionDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        message: 'Your account has been deactivated',
      };
      mockGdprService.requestAccountDeletion.mockResolvedValue(expected);

      const proof = { password: 'my-password' };

      const result = await controller.requestDeletion(mockReq as any, proof);

      expect(mockGdprService.requestAccountDeletion).toHaveBeenCalledWith('user-123', proof);
      expect(result.success).toBe(true);
    });

    it('forwards a social token proof untouched', async () => {
      mockGdprService.requestAccountDeletion.mockResolvedValue({ success: true });
      const proof = { socialProvider: 'google', idToken: 'abc' };

      await controller.requestDeletion(mockReq as any, proof as any);

      expect(mockGdprService.requestAccountDeletion).toHaveBeenCalledWith('user-123', proof);
    });

    it('lets the service reject wrong or missing proof (401/403) without swallowing it', async () => {
      mockGdprService.requestAccountDeletion.mockRejectedValue(
        new UnauthorizedException('Incorrect password')
      );

      await expect(controller.requestDeletion(mockReq as any, {})).rejects.toThrow(
        UnauthorizedException
      );
    });
  });

  describe('POST /gdpr/delete rate limit', () => {
    it('is limited to 5 attempts per user per hour, and every attempt counts (no refund)', () => {
      expect(DELETE_ACCOUNT_RATE_LIMIT).toMatchObject({
        name: 'gdpr-delete',
        limit: 5,
        ttl: 60 * 60 * 1000,
        refundStatuses: [],
      });
      expect(Reflect.getMetadata('user-rate-limit', GdprController.prototype.requestDeletion)).toBe(
        DELETE_ACCOUNT_RATE_LIMIT
      );
    });

    const context = (sub: string) =>
      ({
        getHandler: () => GdprController.prototype.requestDeletion,
        getClass: () => GdprController,
        switchToHttp: () => ({
          getRequest: () => ({ user: { sub } }),
          getResponse: () => ({ header: jest.fn() }),
        }),
      }) as never;

    it('the guard lets 5 attempts of a user through, throttles the 6th, and does not throttle another user', async () => {
      const guard = new UserThrottlerGuard(
        new Reflector(),
        new SlidingWindowService(createMockRedisService())
      );

      for (let i = 0; i < 5; i++)
        await expect(guard.canActivate(context('user-a'))).resolves.toBe(true);
      await expect(guard.canActivate(context('user-a'))).rejects.toThrow(ThrottlerException);
      await expect(guard.canActivate(context('user-b'))).resolves.toBe(true);
    });

    it('the 5 attempts are shared across instances (Redis windows): 3 on A and 3 on B throttle the 6th', async () => {
      const redisA = createMockRedisService();
      const guardA = new UserThrottlerGuard(new Reflector(), new SlidingWindowService(redisA));
      const guardB = new UserThrottlerGuard(
        new Reflector(),
        new SlidingWindowService(connectSecondInstance(redisA))
      );

      for (let i = 0; i < 3; i++) await guardA.canActivate(context('user-a'));
      for (let i = 0; i < 2; i++) await guardB.canActivate(context('user-a'));

      await expect(guardB.canActivate(context('user-a'))).rejects.toThrow(ThrottlerException);
      await expect(guardA.canActivate(context('user-a'))).rejects.toThrow(ThrottlerException);
    });
  });
});
