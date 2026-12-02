/**
 * Prompts Service - public prompt answers (GET /profiles/:id/prompts)
 *
 * @module Identity/Prompts
 */

import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { PromptsService } from './prompts.service';
import { ProfileService } from './profile.service';
import { PrismaService } from '../../../common/prisma/prisma.service';

describe('PromptsService.findPublicProfilePrompts', () => {
  let service: PromptsService;
  let prisma: { profilePrompt: { findMany: jest.Mock } };
  let profileService: { resolveVisibleProfile: jest.Mock };

  const row = {
    id: 'pp-1',
    answer: 'Hiking',
    order: 0,
    voiceUrl: 'https://cdn/voice.m4a',
    voiceDuration: 12,
    prompt: { id: 'p-1', text: 'Best weekend?', category: 'LIGHT_FUN' },
  };

  beforeEach(async () => {
    prisma = { profilePrompt: { findMany: jest.fn() } };
    profileService = { resolveVisibleProfile: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PromptsService,
        { provide: PrismaService, useValue: prisma },
        { provide: ProfileService, useValue: profileService },
      ],
    }).compile();

    service = module.get(PromptsService);
  });

  it('returns only public fields for a visible profile', async () => {
    profileService.resolveVisibleProfile.mockResolvedValue({ id: 'profile-1', userId: 'user-1' });
    prisma.profilePrompt.findMany.mockResolvedValue([
      // a row carrying columns that must not leak, in case the select ever widens
      {
        ...row,
        profileId: 'profile-1',
        promptId: 'p-1',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    const result = await service.findPublicProfilePrompts('viewer-1', 'profile-1');

    expect(result).toEqual([row]);
    const json = JSON.stringify(result);
    expect(json).not.toContain('profileId');
    expect(json).not.toContain('promptId');
    expect(json).not.toContain('createdAt');
    expect(json).not.toContain('updatedAt');
  });

  it('checks visibility for the viewer before reading any prompts', async () => {
    profileService.resolveVisibleProfile.mockRejectedValue(
      new NotFoundException('Profile not found')
    );

    await expect(service.findPublicProfilePrompts('viewer-1', 'profile-1')).rejects.toThrow(
      NotFoundException
    );

    expect(profileService.resolveVisibleProfile).toHaveBeenCalledWith('viewer-1', 'profile-1');
    expect(prisma.profilePrompt.findMany).not.toHaveBeenCalled();
  });

  it('queries by the resolved profile id with an allow-listed select', async () => {
    profileService.resolveVisibleProfile.mockResolvedValue({ id: 'profile-1', userId: 'user-1' });
    prisma.profilePrompt.findMany.mockResolvedValue([]);

    // The caller may pass a user id; the query must use the resolved profile id
    await service.findPublicProfilePrompts('viewer-1', 'user-1');

    const args = prisma.profilePrompt.findMany.mock.calls[0]![0];
    expect(args.where).toEqual({ profileId: 'profile-1' });
    expect(args.orderBy).toEqual({ order: 'asc' });
    expect(args.include).toBeUndefined();
    expect(args.select).not.toHaveProperty('profileId');
    expect(args.select).not.toHaveProperty('promptId');
  });

  it('normalises a missing voice to null', async () => {
    profileService.resolveVisibleProfile.mockResolvedValue({ id: 'profile-1', userId: 'user-1' });
    prisma.profilePrompt.findMany.mockResolvedValue([
      { id: 'pp-2', answer: 'Tea', order: 1, prompt: row.prompt },
    ]);

    const [result] = await service.findPublicProfilePrompts('viewer-1', 'profile-1');

    expect(result).toMatchObject({ voiceUrl: null, voiceDuration: null });
  });
});
