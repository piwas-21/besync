import { act, renderHook, waitFor } from '@testing-library/react-native';
import { serverMessage, useProfileFields } from '../useProfileFields';

const mockGet = jest.fn();
const mockUpdate = jest.fn();
jest.mock('../../../../api', () => ({
  profileApi: {
    getMyProfile: (...a: unknown[]) => mockGet(...a),
    updateProfile: (...a: unknown[]) => mockUpdate(...a),
  },
}));

const profile = { id: 'p1', displayName: 'Sam', gender: 'woman', bio: 'Hi', datingMode: 'LONG_TERM' };

beforeEach(() => {
  mockGet.mockReset().mockResolvedValue(profile);
  mockUpdate.mockReset().mockResolvedValue({});
});

describe('useProfileFields', () => {
  it('loads the profile once', async () => {
    const { result } = renderHook(() => useProfileFields());
    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.profile).toMatchObject({ displayName: 'Sam' });
    expect(mockGet).toHaveBeenCalledTimes(1);
  });

  it('reports a failed load and can retry', async () => {
    mockGet.mockRejectedValueOnce(new Error('offline'));
    const { result } = renderHook(() => useProfileFields());
    await waitFor(() => expect(result.current.status).toBe('error'));
    await act(async () => {
      await result.current.retry();
    });
    expect(result.current.status).toBe('ready');
  });

  it('keeps showing the profile when a later reload fails', async () => {
    const { result } = renderHook(() => useProfileFields());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    mockGet.mockRejectedValueOnce(new Error('offline'));
    await act(async () => {
      await result.current.reload();
    });
    expect(result.current.status).toBe('ready');
    expect(result.current.profile).not.toBeNull();
  });

  it('save sends only the given key and then shows it', async () => {
    const { result } = renderHook(() => useProfileFields());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    await act(async () => {
      await result.current.save({ displayName: 'Sammy' });
    });
    expect(mockUpdate).toHaveBeenCalledWith({ displayName: 'Sammy' });
    expect(result.current.profile?.displayName).toBe('Sammy');
    expect(result.current.profile?.bio).toBe('Hi');
  });

  it('a failed save rejects and leaves the profile as it was', async () => {
    mockUpdate.mockRejectedValueOnce(new Error('400'));
    const { result } = renderHook(() => useProfileFields());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    await act(async () => {
      await expect(result.current.save({ bio: 'New' })).rejects.toThrow('400');
    });
    expect(result.current.profile?.bio).toBe('Hi');
  });

  it('a picker save shows at once and rolls back when the server refuses', async () => {
    let reject: (reason: Error) => void = () => undefined;
    mockUpdate.mockReturnValueOnce(new Promise((_resolve, rej) => (reject = rej)));
    const { result } = renderHook(() => useProfileFields());
    await waitFor(() => expect(result.current.status).toBe('ready'));

    let outcome: Promise<boolean> = Promise.resolve(true);
    act(() => {
      outcome = result.current.saveOptimistic({ gender: 'man' });
    });
    expect(result.current.profile?.gender).toBe('man');
    await act(async () => {
      reject(new Error('500'));
      expect(await outcome).toBe(false);
    });
    expect(result.current.profile?.gender).toBe('woman');
  });

  it('a picker save that works keeps the choice', async () => {
    const { result } = renderHook(() => useProfileFields());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    await act(async () => {
      expect(await result.current.saveOptimistic({ datingMode: 'CASUAL' })).toBe(true);
    });
    expect(mockUpdate).toHaveBeenCalledWith({ datingMode: 'CASUAL' });
    expect(result.current.profile?.datingMode).toBe('CASUAL');
  });
});

describe('useProfileFields rollback per key', () => {
  it('an older failure never undoes a newer write to the same key', async () => {
    let rejectFirst: (e: Error) => void = () => undefined;
    mockUpdate.mockReturnValueOnce(new Promise((_r, rej) => (rejectFirst = rej))).mockResolvedValueOnce({});
    const { result } = renderHook(() => useProfileFields());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    let first: Promise<boolean> = Promise.resolve(true);
    act(() => {
      first = result.current.saveOptimistic({ gender: 'man' });
    });
    await act(async () => {
      await result.current.saveOptimistic({ gender: 'non-binary' });
    });
    await act(async () => {
      rejectFirst(new Error('500'));
      await first;
    });
    expect(result.current.profile?.gender).toBe('non-binary');
  });

  it('a failure restores only its own keys', async () => {
    let rejectFirst: (e: Error) => void = () => undefined;
    mockUpdate.mockReturnValueOnce(new Promise((_r, rej) => (rejectFirst = rej))).mockResolvedValueOnce({});
    const { result } = renderHook(() => useProfileFields());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    let first: Promise<boolean> = Promise.resolve(true);
    act(() => {
      first = result.current.saveOptimistic({ gender: 'man' });
    });
    await act(async () => {
      await result.current.saveOptimistic({ datingMode: 'CASUAL' });
    });
    await act(async () => {
      rejectFirst(new Error('500'));
      await first;
    });
    expect(result.current.profile?.gender).toBe('woman');
    expect(result.current.profile?.datingMode).toBe('CASUAL');
  });
});

describe('useProfileFields last confirmed value', () => {
  it('takes the value the server answered with as the confirmed one', async () => {
    mockUpdate.mockResolvedValueOnce({ gender: 'man' }).mockRejectedValueOnce(new Error('500'));
    const { result } = renderHook(() => useProfileFields());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    await act(async () => {
      await result.current.saveOptimistic({ gender: 'MAN-ish' });
    });
    expect(result.current.profile?.gender).toBe('man');
    await act(async () => {
      await result.current.saveOptimistic({ gender: 'non-binary' });
    });
    expect(result.current.profile?.gender).toBe('man');
  });

  it('when an older write fails after a newer one already failed, the confirmed server value comes back', async () => {
    let rejectFirst: (e: Error) => void = () => undefined;
    let rejectSecond: (e: Error) => void = () => undefined;
    mockUpdate
      .mockReturnValueOnce(new Promise((_r, rej) => (rejectFirst = rej)))
      .mockReturnValueOnce(new Promise((_r, rej) => (rejectSecond = rej)));
    const { result } = renderHook(() => useProfileFields());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    let first: Promise<boolean> = Promise.resolve(true);
    let second: Promise<boolean> = Promise.resolve(true);
    act(() => {
      first = result.current.saveOptimistic({ gender: 'man' });
    });
    act(() => {
      second = result.current.saveOptimistic({ gender: 'non-binary' });
    });
    await act(async () => {
      rejectSecond(new Error('500'));
      expect(await second).toBe(false);
    });
    await act(async () => {
      rejectFirst(new Error('500'));
      expect(await first).toBe(false);
    });
    // Not "man": that was never confirmed.
    expect(result.current.profile?.gender).toBe('woman');
  });

  it('a confirmed write becomes the value later failures fall back to', async () => {
    mockUpdate.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('500'));
    const { result } = renderHook(() => useProfileFields());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    await act(async () => {
      expect(await result.current.saveOptimistic({ gender: 'man' })).toBe(true);
    });
    await act(async () => {
      expect(await result.current.saveOptimistic({ gender: 'non-binary' })).toBe(false);
    });
    expect(result.current.profile?.gender).toBe('man');
  });

  it('counts accepted saves only', async () => {
    mockUpdate.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('500'));
    const { result } = renderHook(() => useProfileFields());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    await act(async () => {
      await result.current.save({ bio: 'One' });
      await result.current.saveOptimistic({ gender: 'man' });
    });
    expect(result.current.savedCount).toBe(1);
  });
});

describe('serverMessage', () => {
  it('reads a string or joins a list, otherwise null', () => {
    expect(serverMessage({ response: { data: { message: 'Nope' } } })).toBe('Nope');
    expect(serverMessage({ response: { data: { message: ['a', 'b'] } } })).toBe('a\nb');
    expect(serverMessage(new Error('x'))).toBeNull();
    expect(serverMessage(null)).toBeNull();
  });
});
