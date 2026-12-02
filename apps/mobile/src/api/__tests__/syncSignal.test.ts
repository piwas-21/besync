const mockGet = jest.fn();
const mockPost = jest.fn();
jest.mock('../client', () => ({
  __esModule: true,
  default: { get: (...a: unknown[]) => mockGet(...a), post: (...a: unknown[]) => mockPost(...a) },
}));

import { syncSignalApi } from '../syncSignal';

describe('syncSignalApi', () => {
  it('accept posts to /sync-signal/{id}/accept and returns the match', async () => {
    const data = {
      success: true,
      matchId: 'm1',
      conversationId: 'c1',
      openingContext: { fromUserId: 'u1', note: 'Hi', target: null, source: 'signal' },
    };
    mockPost.mockResolvedValue({ data });
    await expect(syncSignalApi.accept('s1')).resolves.toEqual(data);
    expect(mockPost).toHaveBeenCalledWith('/sync-signal/s1/accept');
  });

  it('getReceived returns the target and item of each signal', async () => {
    const data = [
      { id: 's1', fromUserId: 'u1', message: 'Hi', createdAt: 'x', targetType: 'photo', targetId: 'p1', item: { type: 'photo', url: 'u' } },
    ];
    mockGet.mockResolvedValue({ data });
    await expect(syncSignalApi.getReceived()).resolves.toEqual(data);
    expect(mockGet).toHaveBeenCalledWith('/sync-signal/received');
  });
});
