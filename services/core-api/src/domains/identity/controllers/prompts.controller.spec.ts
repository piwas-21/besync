/**
 * Prompts Controller - GET /profiles/:id/prompts is a viewer-aware public view
 */

import 'reflect-metadata';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { ParseUUIDPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PromptsController } from './prompts.controller';
import { PromptsService } from '../services/prompts.service';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';

const mockPromptsService = {
  findByUserId: jest.fn(),
  findPublicProfilePrompts: jest.fn(),
};

const req = { user: { sub: 'viewer-1', email: 'viewer@besync.app' } };

describe('PromptsController', () => {
  let controller: PromptsController;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [PromptsController],
      providers: [{ provide: PromptsService, useValue: mockPromptsService }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get(PromptsController);
  });

  it("getProfilePrompts passes the authenticated viewer to the public lookup", async () => {
    const answers = [{ id: 'pp-1', answer: 'Hiking' }];
    mockPromptsService.findPublicProfilePrompts.mockResolvedValue(answers);

    const result = await controller.getProfilePrompts(req, '550e8400-e29b-41d4-a716-446655440000');

    expect(mockPromptsService.findPublicProfilePrompts).toHaveBeenCalledWith(
      'viewer-1',
      '550e8400-e29b-41d4-a716-446655440000',
    );
    expect(result).toBe(answers);
  });

  it('getProfilePrompts validates :id as a UUID', () => {
    const args = Reflect.getMetadata(ROUTE_ARGS_METADATA, PromptsController, 'getProfilePrompts');
    const pipes = Object.values<{ pipes: unknown[] }>(args).flatMap((a) => a.pipes);

    expect(pipes.some((p) => p instanceof ParseUUIDPipe || p === ParseUUIDPipe)).toBe(true);
  });

  it('getMyPrompts still returns the owner full rows', async () => {
    const rows = [{ id: 'pp-1', profileId: 'profile-1', promptId: 'p-1' }];
    mockPromptsService.findByUserId.mockResolvedValue(rows);

    const result = await controller.getMyPrompts(req);

    expect(mockPromptsService.findByUserId).toHaveBeenCalledWith('viewer-1');
    expect(result).toBe(rows);
  });
});
