const mockGet = jest.fn();
const mockPut = jest.fn();
jest.mock('../client', () => ({
  __esModule: true,
  default: { get: (...a: unknown[]) => mockGet(...a), put: (...a: unknown[]) => mockPut(...a) },
}));

import { profilePauseApi } from '../profilePause';

describe('profilePauseApi', () => {
  it('get reads GET /profile/pause', async () => {
    mockGet.mockResolvedValue({ data: { paused: false, pausedAt: null } });
    await expect(profilePauseApi.get()).resolves.toEqual({ paused: false, pausedAt: null });
    expect(mockGet).toHaveBeenCalledWith('/profile/pause');
  });

  it('set sends PUT /profile/pause with { paused }', async () => {
    mockPut.mockResolvedValue({ data: { paused: true, pausedAt: '2026-11-29T10:00:00Z' } });
    await expect(profilePauseApi.set(true)).resolves.toEqual({
      paused: true,
      pausedAt: '2026-11-29T10:00:00Z',
    });
    expect(mockPut).toHaveBeenCalledWith('/profile/pause', { paused: true });
  });
});
