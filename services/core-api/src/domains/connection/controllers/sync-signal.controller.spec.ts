/**
 * Sync Signal Controller - premium limit plumbing stays intact
 */

import { Test, TestingModule } from '@nestjs/testing';
import { SyncSignalController } from './sync-signal.controller';
import { SyncSignalService } from '../services/sync-signal.service';
import { JwtAuthGuard } from '../../identity/guards/jwt-auth.guard';
import { ConflictException } from '@nestjs/common';
import { YourTurnService } from '../../communication/services/your-turn.service';

const mockSyncSignalService = {
  sendSignal: jest.fn(),
  getReceivedSignals: jest.fn(),
  getRemainingSignals: jest.fn(),
};

const mockYourTurn = { assertBelowCap: jest.fn() };

const freeReq: any = { user: { sub: 'user-1', email: 'a@besync.app', isPremium: false } };
const premiumReq: any = { user: { sub: 'user-2', email: 'b@besync.app', isPremium: true } };

describe('SyncSignalController', () => {
  let controller: SyncSignalController;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [SyncSignalController],
      providers: [
        { provide: SyncSignalService, useValue: mockSyncSignalService },
        { provide: YourTurnService, useValue: mockYourTurn },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get(SyncSignalController);
  });

  it('sendSignal forwards the sender, target, message and premium flag', async () => {
    mockSyncSignalService.sendSignal.mockResolvedValue({ success: true, signalId: 's-1' });

    await controller.sendSignal(freeReq, { toUserId: 'user-9', message: 'A thoughtful note' });
    await controller.sendSignal(premiumReq, { toUserId: 'user-9', message: 'A thoughtful note' });

    expect(mockSyncSignalService.sendSignal).toHaveBeenNthCalledWith(
      1,
      'user-1',
      'user-9',
      'A thoughtful note',
      false,
      undefined
    );
    expect(mockSyncSignalService.sendSignal).toHaveBeenNthCalledWith(
      2,
      'user-2',
      'user-9',
      'A thoughtful note',
      true,
      undefined
    );
  });

  it('sendSignal passes the liked item on when both fields are sent (T-214)', async () => {
    mockSyncSignalService.sendSignal.mockResolvedValue({ success: true, signalId: 's-1' });
    const id = '550e8400-e29b-41d4-a716-446655440001';

    await controller.sendSignal(freeReq, {
      toUserId: 'user-9',
      message: 'A thoughtful note',
      targetType: 'prompt',
      targetId: id,
    });

    expect(mockSyncSignalService.sendSignal).toHaveBeenCalledWith(
      'user-1',
      'user-9',
      'A thoughtful note',
      false,
      { type: 'prompt', id }
    );
  });

  it('refuses with 409 YOUR_TURN_LIMIT before sending when the cap is reached', async () => {
    mockYourTurn.assertBelowCap.mockRejectedValueOnce(
      new ConflictException({ code: 'YOUR_TURN_LIMIT', yourTurnCount: 6, cap: 6 })
    );

    await expect(
      controller.sendSignal(freeReq, { toUserId: 'user-9', message: 'A thoughtful note' })
    ).rejects.toMatchObject({ status: 409 });
    expect(mockYourTurn.assertBelowCap).toHaveBeenCalledWith('user-1');
    expect(mockSyncSignalService.sendSignal).not.toHaveBeenCalled();
  });

  it('getRemainingSignals reports 1/day for free and 5/day for premium', async () => {
    mockSyncSignalService.getRemainingSignals.mockResolvedValue(1);

    await expect(controller.getRemainingSignals(freeReq)).resolves.toEqual({
      remaining: 1,
      dailyLimit: 1,
      isPremium: false,
    });
    await expect(controller.getRemainingSignals(premiumReq)).resolves.toEqual({
      remaining: 1,
      dailyLimit: 5,
      isPremium: true,
    });
  });

  it('getReceivedSignals reads for the authenticated user only', async () => {
    mockSyncSignalService.getReceivedSignals.mockResolvedValue([]);

    await controller.getReceivedSignals(freeReq);

    expect(mockSyncSignalService.getReceivedSignals).toHaveBeenCalledWith('user-1', undefined);
  });

  it('getReceivedSignals forwards the validated limit', async () => {
    mockSyncSignalService.getReceivedSignals.mockResolvedValue([]);

    await controller.getReceivedSignals(freeReq, { limit: 30 });

    expect(mockSyncSignalService.getReceivedSignals).toHaveBeenCalledWith('user-1', 30);
  });
});
