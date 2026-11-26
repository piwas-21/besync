/**
 * Discovery Controller - Unit Tests
 *
 * R4: Controller layer tests for discovery feed, like, and pass endpoints.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { DiscoveryController } from './discovery.controller';
import { DiscoveryService } from '../services/discovery.service';
import { JwtAuthGuard } from '../../identity/guards/jwt-auth.guard';

const mockDiscoveryService = {
  getDiscoveryFeed: jest.fn(),
  likeProfile: jest.fn(),
  passProfile: jest.fn(),
};

const mockReq = {
  user: { sub: 'user-123', email: 'test@besync.app', isPremium: false },
};

const mockPremiumReq = {
  user: { sub: 'user-456', email: 'premium@besync.app', isPremium: true },
};

describe('DiscoveryController', () => {
  let controller: DiscoveryController;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [DiscoveryController],
      providers: [{ provide: DiscoveryService, useValue: mockDiscoveryService }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<DiscoveryController>(DiscoveryController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('getFeed', () => {
    it('should return discovery feed for free user', async () => {
      const expected = {
        profiles: [{ id: 'p1', displayName: 'Alice' }],
        remainingPicks: 8,
        dailyLimit: 10,
      };
      mockDiscoveryService.getDiscoveryFeed.mockResolvedValue(expected);

      const result = await controller.getFeed(mockReq as any);

      expect(mockDiscoveryService.getDiscoveryFeed).toHaveBeenCalledWith('user-123', false);
      expect(result).toEqual(expected);
    });

    it('should pass isPremium flag for premium users', async () => {
      const expected = {
        profiles: [],
        remainingPicks: 25,
        dailyLimit: 25,
      };
      mockDiscoveryService.getDiscoveryFeed.mockResolvedValue(expected);

      const result = await controller.getFeed(mockPremiumReq as any);

      expect(mockDiscoveryService.getDiscoveryFeed).toHaveBeenCalledWith('user-456', true);
      expect(result.dailyLimit).toBe(25);
    });

    it('should default isPremium to false when undefined', async () => {
      const reqNoPremium = { user: { sub: 'user-789', email: 'test@besync.app' } };
      mockDiscoveryService.getDiscoveryFeed.mockResolvedValue({
        profiles: [],
        remainingPicks: 10,
        dailyLimit: 10,
      });

      await controller.getFeed(reqNoPremium as any);

      expect(mockDiscoveryService.getDiscoveryFeed).toHaveBeenCalledWith('user-789', false);
    });
  });

  describe('likeProfile', () => {
    it('should delegate to discoveryService.likeProfile', async () => {
      const expected = { success: true, isMatch: false };
      mockDiscoveryService.likeProfile.mockResolvedValue(expected);

      const result = await controller.likeProfile(
        mockReq as any,
        { toUserId: 'user-target' } as any
      );

      expect(mockDiscoveryService.likeProfile).toHaveBeenCalledWith('user-123', 'user-target');
      expect(result).toEqual(expected);
    });

    it('should return match info when mutual like', async () => {
      const expected = { success: true, isMatch: true, matchId: 'match-001' };
      mockDiscoveryService.likeProfile.mockResolvedValue(expected);

      const result = await controller.likeProfile(
        mockReq as any,
        { toUserId: 'user-mutual' } as any
      );

      expect(result.isMatch).toBe(true);
      expect(result.matchId).toBe('match-001');
    });
  });

  describe('passProfile', () => {
    it('should delegate to discoveryService.passProfile', async () => {
      const expected = { success: true };
      mockDiscoveryService.passProfile.mockResolvedValue(expected);

      const result = await controller.passProfile(mockReq as any, { toUserId: 'user-skip' } as any);

      expect(mockDiscoveryService.passProfile).toHaveBeenCalledWith('user-123', 'user-skip');
      expect(result).toEqual(expected);
    });
  });
});
