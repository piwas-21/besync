import { act, renderHook, waitFor } from '@testing-library/react-native';

const mockGetFeed = jest.fn();
const mockLike = jest.fn();
const mockPass = jest.fn();
const mockUndoPass = jest.fn();
const mockGetProfile = jest.fn();

jest.mock('../../../api/discover', () => ({
  discoveryApi: {
    getFeed: (...a: unknown[]) => mockGetFeed(...a),
    like: (...a: unknown[]) => mockLike(...a),
    pass: (...a: unknown[]) => mockPass(...a),
    undoPass: (...a: unknown[]) => mockUndoPass(...a),
  },
  NOTHING_TO_UNDO: 'NOTHING_TO_UNDO',
  UNDO_UNAVAILABLE: 'UNDO_UNAVAILABLE',
}));
jest.mock('../../../api/profile', () => ({
  profileApi: { getProfile: (...a: unknown[]) => mockGetProfile(...a) },
}));
jest.mock('../../../services/analytics', () => ({ track: jest.fn() }));
jest.mock('expo-image', () => ({ Image: { prefetch: jest.fn(() => Promise.resolve(true)) } }));

import { Image } from 'expo-image';
import { haptics } from '../../../design/haptics';
import { useDiscoverDeck } from '../useDiscoverDeck';
import { feedProfile, pausedError, publicProfile, yourTurnError } from './fixtures';

const feed = (ids: string[], remainingPicks = 5) => ({
  profiles: ids.map((id) => feedProfile(id)),
  remainingPicks,
  dailyLimit: 10,
});

const loaded = async (ids: string[] = ['1', '2', '3'], remainingPicks = 5) => {
  mockGetFeed.mockResolvedValue(feed(ids, remainingPicks));
  const hook = renderHook(() => useDiscoverDeck());
  await waitFor(() => expect(hook.result.current.status).toBe('ready'));
  // Let the detail fetches (current card and prefetch) land inside act.
  await waitFor(() => expect(hook.result.current.detail).not.toBeNull());
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return hook;
};

beforeEach(() => {
  jest.clearAllMocks();
  mockGetProfile.mockImplementation((id: string) => Promise.resolve(publicProfile(id)));
  mockLike.mockResolvedValue({ success: true, isMatch: false });
  mockPass.mockResolvedValue({ success: true });
});

describe('useDiscoverDeck', () => {
  it("loads the feed and exposes the first card and the allowance", async () => {
    const { result } = await loaded();
    expect(result.current.current?.id).toBe('1');
    expect(result.current).toMatchObject({ seen: 0, remainingPicks: 5, dailyLimit: 10, done: false });
  });

  it('takes remainingPicks from the new feed on a reload, not from earlier passes', async () => {
    const { result } = await loaded(['1', '2', '3'], 5);
    act(() => result.current.pass(result.current.current!));
    expect(result.current.remainingPicks).toBe(5);
    mockGetFeed.mockResolvedValue(feed(['4', '5'], 3));
    await act(async () => {
      await result.current.reload();
    });
    expect(result.current).toMatchObject({ remainingPicks: 3, dailyLimit: 10, seen: 0 });
  });

  it('reports an error and recovers on reload', async () => {
    mockGetFeed.mockRejectedValueOnce(new Error('offline'));
    const { result } = renderHook(() => useDiscoverDeck());
    await waitFor(() => expect(result.current.status).toBe('error'));

    mockGetFeed.mockResolvedValue(feed(['1']));
    await act(async () => {
      await result.current.reload();
    });
    expect(result.current.status).toBe('ready');
    await waitFor(() => expect(result.current.detail).not.toBeNull());
  });

  it('loads the public profile of the current card and prefetches the next one only', async () => {
    const { result } = await loaded();
    await waitFor(() => expect(result.current.detail?.id).toBe('1'));
    expect(mockGetProfile.mock.calls.map((c) => c[0]).sort()).toEqual(['1', '2']);
    expect(result.current.detailLoading).toBe(false);
  });

  it('advances on pass without spending a pick, and ignores a failing pass call', async () => {
    mockPass.mockRejectedValue(new Error('offline'));
    const { result } = await loaded();
    act(() => result.current.pass(result.current.current!));
    expect(result.current.current?.id).toBe('2');
    expect(result.current).toMatchObject({ seen: 1, remainingPicks: 5 });
    expect(mockPass).toHaveBeenCalledWith('1');
  });

  it('spends a pick on a like and finishes when none are left', async () => {
    const { result } = await loaded(['1', '2'], 1);
    let outcome;
    await act(async () => {
      outcome = await result.current.like(result.current.current!, { note: 'hi' });
    });
    expect(outcome).toEqual({ kind: 'sent', isMatch: false });
    expect(mockLike).toHaveBeenCalledWith('1', { note: 'hi' });
    expect(result.current).toMatchObject({ remainingPicks: 0, done: true });
  });


  it('keeps the match (who, their photo, the liked item and comment) until it is dismissed, with one success haptic', async () => {
    const openingContext = {
      fromUserId: 'me',
      note: 'Love this',
      target: { type: 'prompt', id: 'a' },
      item: { type: 'prompt', question: 'Q', answer: 'A' },
    };
    mockLike.mockResolvedValue({ success: true, isMatch: true, matchId: 'm-1', openingContext });
    const { result } = await loaded();
    const success = jest.spyOn(haptics, 'success').mockImplementation(() => undefined);
    await act(async () => {
      await result.current.like(result.current.current!, { note: 'Love this' });
    });
    expect(result.current.match).toEqual({
      userId: '1',
      name: 'Person 1',
      photoUrl: 'https://img/1-1.jpg',
      matchId: 'm-1',
      openingContext,
    });
    expect(success).toHaveBeenCalledTimes(1);
    // No timer takes it away: the person closes it.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 3500));
    });
    expect(result.current.match).not.toBeNull();
    act(() => result.current.dismissMatch());
    expect(result.current.match).toBeNull();
    success.mockRestore();
  }, 15000);

  it('keeps a match without photo, match id or opening context to who it is', async () => {
    mockLike.mockResolvedValue({ success: true, isMatch: true });
    const { result } = await loaded();
    const success = jest.spyOn(haptics, 'success').mockImplementation(() => undefined);
    await act(async () => {
      await result.current.like({ ...result.current.current!, photos: [] });
    });
    expect(result.current.match).toEqual({ userId: '1', name: 'Person 1', photoUrl: null });
    expect(Object.keys(result.current.match ?? {})).toEqual(['userId', 'name', 'photoUrl']);
    expect(success).toHaveBeenCalledTimes(1);
    success.mockRestore();
  });

  it('still answers a like that lands after the screen is gone, without touching its state', async () => {
    const { result, unmount } = await loaded();
    const profile = result.current.current!;
    const { like } = result.current;
    const success = jest.spyOn(haptics, 'success').mockImplementation(() => undefined);
    unmount();
    mockLike.mockResolvedValueOnce({ success: true, isMatch: true, matchId: 'm-2' });
    await expect(like(profile)).resolves.toEqual({ kind: 'sent', isMatch: true });
    expect(success).toHaveBeenCalledTimes(1);
    mockLike.mockRejectedValueOnce({ response: { status: 429, data: { code: 'DAILY_LIKES_REACHED' } } });
    await expect(like(profile)).resolves.toEqual({ kind: 'dailyLimit' });
    mockLike.mockRejectedValueOnce({ response: { status: 404 } });
    await expect(like(profile)).resolves.toEqual({ kind: 'unavailable' });
    expect(result.current.match).toBeNull();
    expect(result.current.current?.id).toBe('1');
    success.mockRestore();
  });

  it('prefetches the first photo of the next two cards, and again as the deck advances', async () => {
    const prefetch = Image.prefetch as jest.Mock;
    prefetch.mockClear();
    const { result } = await loaded(['1', '2', '3', '4']);
    expect(prefetch).toHaveBeenLastCalledWith(['https://img/2-1.jpg', 'https://img/3-1.jpg']);
    act(() => result.current.pass(result.current.current!));
    expect(prefetch).toHaveBeenLastCalledWith(['https://img/3-1.jpg', 'https://img/4-1.jpg']);
  });

  it('keeps the card and reports the limit on a 409 YOUR_TURN_LIMIT', async () => {
    mockLike.mockRejectedValue(yourTurnError(6, 6));
    const { result } = await loaded();
    let outcome;
    await act(async () => {
      outcome = await result.current.like(result.current.current!);
    });
    expect(outcome).toEqual({ kind: 'yourTurnLimit', count: 6, cap: 6 });
    expect(result.current.current?.id).toBe('1');
    expect(result.current.remainingPicks).toBe(5);
  });

  it('keeps the card and reports "paused" on a 409 PROFILE_PAUSED (no advance, no pick spent)', async () => {
    mockLike.mockRejectedValue(pausedError());
    const { result } = await loaded();
    let outcome;
    await act(async () => {
      outcome = await result.current.like(result.current.current!);
    });
    expect(outcome).toEqual({ kind: 'paused' });
    expect(result.current.current?.id).toBe('1');
    expect(result.current.remainingPicks).toBe(5);
    expect(result.current.seen).toBe(0);
  });

  it('removes the card when the like says the person is gone (404)', async () => {
    mockLike.mockRejectedValue({ response: { status: 404 } });
    const { result } = await loaded();
    let outcome;
    await act(async () => {
      outcome = await result.current.like(result.current.current!);
    });
    expect(outcome).toEqual({ kind: 'unavailable' });
    expect(result.current.current?.id).toBe('2');
  });

  it('reports a plain failure and keeps the card for other errors', async () => {
    mockLike.mockRejectedValue({ response: { status: 500 } });
    const { result } = await loaded();
    let outcome;
    await act(async () => {
      outcome = await result.current.like(result.current.current!);
    });
    expect(outcome).toEqual({ kind: 'failed' });
    expect(result.current.current?.id).toBe('1');
  });

  it('removeProfile drops a card without counting it as seen', async () => {
    const { result } = await loaded();
    act(() => result.current.removeProfile('1'));
    expect(result.current.current?.id).toBe('2');
    expect(result.current).toMatchObject({ seen: 0 });
  });

  it('applies only the newest feed answer when requests overlap (T-118)', async () => {
    let resolveSlow: (value: unknown) => void = () => undefined;
    mockGetFeed
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveSlow = resolve;
        }),
      )
      .mockResolvedValueOnce(feed(['fast']));
    const { result, rerender } = renderHook(
      ({ filters }: { filters: { minAge: number } | undefined }) => useDiscoverDeck({ filters }),
      { initialProps: { filters: { minAge: 30 } as { minAge: number } | undefined } },
    );
    rerender({ filters: undefined });
    await waitFor(() => expect(result.current.current?.id).toBe('fast'));
    await act(async () => {
      resolveSlow(feed(['slow']));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(result.current.current?.id).toBe('fast');
  });
});
