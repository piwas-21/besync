/**
 * Discovery Controller - Unit Tests
 *
 * R4: Controller layer tests for discovery feed, like, and pass endpoints.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException } from '@nestjs/common';
import { YourTurnService } from '../../communication/services/your-turn.service';
import { DiscoveryController } from './discovery.controller';
import { DiscoveryCountService } from '../services/discovery-count.service';
import { DiscoveryFilterSettingsService } from '../services/discovery-filter-settings.service';
import { PassUndoService } from '../services/pass-undo.service';
import { DiscoveryService } from '../services/discovery.service';
import { UserThrottlerGuard } from '../../safety/guards/user-throttler.guard';
import { JwtAuthGuard } from '../../identity/guards/jwt-auth.guard';

const mockDiscoveryService = {
  getDiscoveryFeed: jest.fn(),
  likeProfile: jest.fn(),
  getSentLikes: jest.fn(),
  passProfile: jest.fn(),
};

const mockPassUndo = { undo: jest.fn(), isAvailable: jest.fn() };

const mockYourTurn = { assertBelowCap: jest.fn() };

const mockReq = {
  user: { sub: 'user-123', email: 'test@besync.app', isPremium: false },
};

const mockPremiumReq = {
  user: { sub: 'user-456', email: 'premium@besync.app', isPremium: true },
};

describe('DiscoveryController', () => {
  const mockCount = { count: jest.fn().mockResolvedValue({ count: 5, capped: false }) };
  const mockSettings = {
    get: jest.fn().mockResolvedValue({ dealbreakers: [] }),
    save: jest.fn().mockResolvedValue({ dealbreakers: ['height'] }),
    reset: jest.fn().mockResolvedValue({ dealbreakers: [] }),
  };
  let controller: DiscoveryController;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [DiscoveryController],
      providers: [
        { provide: DiscoveryService, useValue: mockDiscoveryService },
        { provide: YourTurnService, useValue: mockYourTurn },
        { provide: PassUndoService, useValue: mockPassUndo },
        { provide: DiscoveryCountService, useValue: mockCount },
        { provide: DiscoveryFilterSettingsService, useValue: mockSettings },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(UserThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<DiscoveryController>(DiscoveryController);
  });

  it('likeProfile is refused with 409 YOUR_TURN_LIMIT at the cap and never reaches the service', async () => {
    mockYourTurn.assertBelowCap.mockRejectedValueOnce(
      new ConflictException({ code: 'YOUR_TURN_LIMIT', yourTurnCount: 6, cap: 6 })
    );

    await expect(
      controller.likeProfile(mockReq as never, { toUserId: 'user-9' } as never)
    ).rejects.toMatchObject({ status: 409 });
    expect(mockYourTurn.assertBelowCap).toHaveBeenCalledWith('user-123');
    expect(mockDiscoveryService.likeProfile).not.toHaveBeenCalled();
  });

  it('likeProfile goes through below the cap', async () => {
    mockYourTurn.assertBelowCap.mockResolvedValueOnce(undefined);
    mockDiscoveryService.likeProfile.mockResolvedValue({ success: true, isMatch: false });

    await controller.likeProfile(mockReq as never, { toUserId: 'user-9' } as never);

    expect(mockDiscoveryService.likeProfile).toHaveBeenCalled();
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

      expect(mockDiscoveryService.getDiscoveryFeed).toHaveBeenCalledWith(
        'user-123',
        false,
        undefined
      );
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

      expect(mockDiscoveryService.getDiscoveryFeed).toHaveBeenCalledWith(
        'user-456',
        true,
        undefined
      );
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

      expect(mockDiscoveryService.getDiscoveryFeed).toHaveBeenCalledWith(
        'user-789',
        false,
        undefined
      );
    });
  });

  describe('getFeed filters (T-118)', () => {
    it('passes the parsed query to the service, free user included (no Premium gate)', async () => {
      mockDiscoveryService.getDiscoveryFeed.mockResolvedValue({ profiles: [] });
      const query = { minAge: 25, smoking: ['NEVER'] };

      await controller.getFeed(mockReq as never, query);

      expect(mockDiscoveryService.getDiscoveryFeed).toHaveBeenCalledWith('user-123', false, query);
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

      expect(mockDiscoveryService.likeProfile).toHaveBeenCalledWith(
        'user-123',
        'user-target',
        { targetType: undefined, targetId: undefined, note: undefined, privateNote: undefined },
        false
      );
      expect(result).toEqual(expected);
    });

    it('takes Premium from the authenticated user, never from the body (T-197)', async () => {
      mockDiscoveryService.likeProfile.mockResolvedValue({ success: true, isMatch: false });

      await controller.likeProfile(
        mockReq as never,
        { toUserId: 'user-target', isPremium: true } as never
      );
      await controller.likeProfile(mockPremiumReq as never, { toUserId: 'user-target' } as never);

      expect(mockDiscoveryService.likeProfile.mock.calls[0][3]).toBe(false);
      expect(mockDiscoveryService.likeProfile.mock.calls[1][3]).toBe(true);
    });

    it('should pass target and both notes to the service', async () => {
      mockDiscoveryService.likeProfile.mockResolvedValue({ success: true, isMatch: false });

      await controller.likeProfile(
        mockReq as never,
        {
          toUserId: 'user-target',
          targetType: 'photo',
          targetId: 'photo-1',
          note: 'Nice trail',
          privateNote: 'met at the climbing gym?',
        } as any
      );

      expect(mockDiscoveryService.likeProfile).toHaveBeenCalledWith(
        'user-123',
        'user-target',
        {
          targetType: 'photo',
          targetId: 'photo-1',
          note: 'Nice trail',
          privateNote: 'met at the climbing gym?',
        },
        false
      );
    });

    it('should list sent likes for anyone', async () => {
      mockDiscoveryService.getSentLikes.mockResolvedValue({ likes: [] });

      await controller.sentLikes({ user: { sub: 'u2' } } as never);

      expect(mockDiscoveryService.getSentLikes).toHaveBeenCalledWith('u2');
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

  it('undoPass returns the restored profile for the signed-in user (T-120)', async () => {
    mockPassUndo.undo.mockResolvedValue({ profile: { id: 'user-9' } });

    await expect(controller.undoPass(mockReq as never)).resolves.toEqual({
      profile: { id: 'user-9' },
    });
    expect(mockPassUndo.undo).toHaveBeenCalledWith('user-123');
  });

  it('undoAvailability wraps the flag and never consumes (T-120)', async () => {
    mockPassUndo.isAvailable.mockResolvedValue(true);

    await expect(controller.undoAvailability(mockReq as never)).resolves.toEqual({
      available: true,
    });
    expect(mockPassUndo.undo).not.toHaveBeenCalled();
  });

  it('rate limits the pass and the undo per user (T-120)', () => {
    for (const handler of [
      DiscoveryController.prototype.passProfile,
      DiscoveryController.prototype.undoPass,
    ]) {
      expect(Reflect.getMetadata('user-rate-limit', handler)).toMatchObject({ limit: 60 });
    }
  });

  it('counts, reads, saves and resets filters for the signed-in user only (T-217)', async () => {
    const req = { user: { sub: 'user-9', email: 'a@b.c' } } as never;
    await expect(controller.countFilters(req, { smoking: ['NEVER'] } as never)).resolves.toEqual({
      count: 5,
      capped: false,
    });
    expect(mockCount.count).toHaveBeenCalledWith('user-9', { smoking: ['NEVER'] }, false);
    await controller.getFilterSettings(req);
    await controller.saveFilterSettings(req, { dealbreakers: ['height'] } as never);
    await controller.resetFilterSettings(req);
    expect(mockSettings.get).toHaveBeenCalledWith('user-9', false);
    expect(mockSettings.save).toHaveBeenCalledWith('user-9', { dealbreakers: ['height'] }, false);
    expect(mockSettings.reset).toHaveBeenCalledWith('user-9', false);
  });

  it('forwards the server-side Premium flag to the count and the settings (T-228)', async () => {
    const premium = { user: { sub: 'user-9', email: 'a@b.c', isPremium: true } } as never;
    await controller.countFilters(premium, {} as never);
    await controller.getFilterSettings(premium);
    await controller.saveFilterSettings(premium, { smoking: ['NEVER'] } as never);
    await controller.resetFilterSettings(premium);
    expect(mockCount.count).toHaveBeenLastCalledWith('user-9', {}, true);
    expect(mockSettings.get).toHaveBeenLastCalledWith('user-9', true);
    expect(mockSettings.save).toHaveBeenLastCalledWith('user-9', { smoking: ['NEVER'] }, true);
    expect(mockSettings.reset).toHaveBeenLastCalledWith('user-9', true);
  });

  it('treats a missing or non-true isPremium as free (T-228)', async () => {
    const odd = { user: { sub: 'user-9', email: 'a@b.c', isPremium: 'true' } } as never;
    await controller.countFilters(odd, {} as never);
    expect(mockCount.count).toHaveBeenLastCalledWith('user-9', {}, false);
  });
});
