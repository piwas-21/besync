/**
 * Profile Controller - GET /profiles/:id is a viewer-aware public view
 */

import 'reflect-metadata';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { ParseUUIDPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { ProfileController } from './profile.controller';
import { ProfileService } from '../services/profile.service';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RedisService } from '../../../common/redis/redis.service';
import { SlidingWindowService } from '../../../common/redis/sliding-window.service';
import { createMockRedisService } from '../../../common/redis/testing/mock-redis';

const mockProfileService = {
  findByUserId: jest.fn(),
  findPublicById: jest.fn(),
};

const req = { user: { sub: 'viewer-1', email: 'viewer@besync.app' } };

describe('ProfileController', () => {
  let controller: ProfileController;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ProfileController],
      providers: [
        { provide: ProfileService, useValue: mockProfileService },
        { provide: RedisService, useFactory: () => createMockRedisService() },
        SlidingWindowService,
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get(ProfileController);
  });

  it('getProfile passes the authenticated viewer to the public lookup', async () => {
    const publicProfile = { id: 'user-2', displayName: 'Ada' };
    mockProfileService.findPublicById.mockResolvedValue(publicProfile);

    const result = await controller.getProfile(req, '550e8400-e29b-41d4-a716-446655440000');

    expect(mockProfileService.findPublicById).toHaveBeenCalledWith(
      'viewer-1',
      '550e8400-e29b-41d4-a716-446655440000'
    );
    expect(result).toBe(publicProfile);
  });

  it('getProfile validates :id as a UUID (no raw Prisma errors)', () => {
    const args = Reflect.getMetadata(ROUTE_ARGS_METADATA, ProfileController, 'getProfile');
    const pipes = Object.values<{ pipes: unknown[] }>(args).flatMap((a) => a.pipes);

    expect(pipes.some((p) => p instanceof ParseUUIDPipe || p === ParseUUIDPipe)).toBe(true);
  });

  it('getMyProfile still returns the owner full profile', async () => {
    const full = { id: 'profile-1', userId: 'viewer-1', latitude: 1, longitude: 2 };
    mockProfileService.findByUserId.mockResolvedValue(full);

    const result = await controller.getMyProfile(req);

    expect(mockProfileService.findByUserId).toHaveBeenCalledWith('viewer-1');
    expect(result).toBe(full);
  });
});
