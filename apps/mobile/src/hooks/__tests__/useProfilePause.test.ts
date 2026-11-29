import { act, renderHook, waitFor } from '@testing-library/react-native';

const mockGet = jest.fn();
const mockSet = jest.fn();
const mockTrack = jest.fn();

jest.mock('../../api/profilePause', () => ({
  profilePauseApi: {
    get: (...a: unknown[]) => mockGet(...a),
    set: (...a: unknown[]) => mockSet(...a),
  },
}));
jest.mock('../../services/analytics', () => ({
  track: (...a: unknown[]) => mockTrack(...a),
}));

import { useProfilePause } from '../useProfilePause';

beforeEach(() => {
  jest.clearAllMocks();
  mockGet.mockResolvedValue({ paused: false, pausedAt: null });
});

describe('useProfilePause', () => {
  it('loads the current state', async () => {
    mockGet.mockResolvedValue({ paused: true, pausedAt: '2026-11-29T10:00:00Z' });
    const { result } = renderHook(() => useProfilePause());
    expect(result.current.loading).toBe(true);

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.paused).toBe(true);
    expect(result.current.error).toBeNull();
  });

  it('flips optimistically, then keeps the server answer and tracks it', async () => {
    let resolveSet: (v: unknown) => void = () => undefined;
    mockSet.mockReturnValue(new Promise((r) => (resolveSet = r)));
    const { result } = renderHook(() => useProfilePause());
    await waitFor(() => expect(result.current.loading).toBe(false));

    let done: Promise<boolean> = Promise.resolve(false);
    act(() => {
      done = result.current.setPaused(true);
    });
    expect(result.current.paused).toBe(true); // before the server answered

    await act(async () => {
      resolveSet({ paused: true, pausedAt: '2026-11-29T10:00:00Z' });
      await done;
    });
    expect(result.current.paused).toBe(true);
    expect(mockSet).toHaveBeenCalledWith(true);
    expect(mockTrack).toHaveBeenCalledWith('profile_paused');
  });

  it('tracks profile_resumed when resuming', async () => {
    mockGet.mockResolvedValue({ paused: true, pausedAt: '2026-11-29T10:00:00Z' });
    mockSet.mockResolvedValue({ paused: false, pausedAt: null });
    const { result } = renderHook(() => useProfilePause());
    await waitFor(() => expect(result.current.paused).toBe(true));

    await act(async () => {
      await result.current.setPaused(false);
    });
    expect(result.current.paused).toBe(false);
    expect(mockTrack).toHaveBeenCalledWith('profile_resumed');
  });

  it('rolls back and exposes the error when the request fails', async () => {
    const failure = { response: { status: 500, data: {} } };
    mockSet.mockRejectedValue(failure);
    const { result } = renderHook(() => useProfilePause());
    await waitFor(() => expect(result.current.loading).toBe(false));

    let ok = true;
    await act(async () => {
      ok = await result.current.setPaused(true);
    });

    expect(ok).toBe(false);
    expect(result.current.paused).toBe(false);
    expect(result.current.error).toBe(failure);
    expect(mockTrack).not.toHaveBeenCalled();
  });

  it('keeps the default and sets error when the initial read fails', async () => {
    const failure = new Error('offline');
    mockGet.mockRejectedValue(failure);
    const { result } = renderHook(() => useProfilePause());

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.paused).toBe(false);
    expect(result.current.error).toBe(failure);
  });
});
