import { act, renderHook, waitFor } from '@testing-library/react-native';

const mockGetReceivedLikes = jest.fn();
const mockLike = jest.fn();
const mockPass = jest.fn();
const mockGetProfile = jest.fn();
const mockGetMyProfile = jest.fn();
jest.mock('../../../api/discover', () => ({
  discoveryApi: {
    getReceivedLikes: (...a: unknown[]) => mockGetReceivedLikes(...a),
    like: (...a: unknown[]) => mockLike(...a),
    pass: (...a: unknown[]) => mockPass(...a),
  },
}));
jest.mock('../../../api/profile', () => ({
  profileApi: {
    getProfile: (...a: unknown[]) => mockGetProfile(...a),
    getMyProfile: (...a: unknown[]) => mockGetMyProfile(...a),
  },
}));
jest.mock('../../../services/analytics', () => ({ track: jest.fn() }));

import { PROFILE_CONCURRENCY, useReceivedLikes } from '../useReceivedLikes';
import { track } from '../../../services/analytics';

const like = (n: number) => ({
  id: `like-${n}`,
  fromUserId: `u${n}`,
  createdAt: '2026-11-28T10:00:00.000Z',
  expiresAt: '2026-12-01T10:00:00.000Z',
  target: null,
  note: null,
});
const person = (id: string) => ({ id, displayName: `Person ${id}`, age: 30, photos: [], prompts: [], badges: [] });
const apiError = (status: number, data: object = {}) => ({ response: { status, data } });

async function loaded(count: number) {
  mockGetReceivedLikes.mockResolvedValue(Array.from({ length: count }, (_, i) => like(i + 1)));
  const hook = renderHook(() => useReceivedLikes());
  await act(async () => {
    await hook.result.current.reload();
  });
  return hook;
}

describe('useReceivedLikes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetMyProfile.mockResolvedValue({ id: 'me', photos: [], prompts: [] });
    mockGetProfile.mockImplementation(async (id: string) => person(id));
  });

  it('loads the likes for a pass holder', async () => {
    const { result } = await loaded(2);
    expect(result.current.status).toBe('ready');
    expect(result.current.likes.map((l) => l.id)).toEqual(['like-1', 'like-2']);
  });

  it('is locked (and holds no data) on 403 PREMIUM_REQUIRED', async () => {
    mockGetReceivedLikes.mockRejectedValue(apiError(403, { code: 'PREMIUM_REQUIRED' }));
    const { result } = renderHook(() => useReceivedLikes());
    await act(async () => {
      await result.current.reload();
    });
    expect(result.current.status).toBe('locked');
    expect(result.current.likes).toEqual([]);
  });

  it('shows an error (not the locked view) on other failures', async () => {
    mockGetReceivedLikes.mockRejectedValue(apiError(500));
    const { result } = renderHook(() => useReceivedLikes());
    await act(async () => {
      await result.current.reload();
    });
    expect(result.current.status).toBe('error');
  });

  it('loads profiles at most 4 at a time, each user once', async () => {
    const pending: Record<string, (v: unknown) => void> = {};
    mockGetProfile.mockImplementation((id: string) => new Promise((resolve) => (pending[id] = resolve)));
    const { result } = await loaded(10);
    const ids = result.current.likes.map((l) => l.fromUserId);
    act(() => result.current.requestProfiles([...ids, ...ids]));
    expect(PROFILE_CONCURRENCY).toBe(4);
    expect(mockGetProfile).toHaveBeenCalledTimes(4);

    await act(async () => pending.u1!(person('u1')));
    expect(mockGetProfile).toHaveBeenCalledTimes(5);
    expect(result.current.likers.u1).toEqual(person('u1'));

    act(() => result.current.requestProfiles(['u1', 'u2']));
    expect(mockGetProfile).toHaveBeenCalledTimes(5);
  });

  it('drops a row whose profile is gone (404), keeps one that only failed to load', async () => {
    mockGetProfile.mockImplementation(async (id: string) => {
      if (id === 'u1') throw apiError(404);
      if (id === 'u2') throw apiError(500);
      return person(id);
    });
    const { result } = await loaded(3);
    await act(async () => result.current.requestProfiles(['u1', 'u2', 'u3']));
    await waitFor(() => expect(result.current.likes.map((l) => l.id)).toEqual(['like-2', 'like-3']));
    expect(result.current.likers.u2).toBe('failed');

    // The next list load asks again for the one that failed.
    await act(async () => {
      await result.current.reload();
    });
    expect(result.current.likers.u2).toBeUndefined();
    await act(async () => result.current.requestProfiles(['u2']));
    expect(mockGetProfile.mock.calls.filter(([id]) => id === 'u2')).toHaveLength(2);
  });

  it('like back on a match removes the row and counts the match, once even on a double tap', async () => {
    mockLike.mockResolvedValue({ success: true, isMatch: true, matchId: 'm1' });
    const { result } = await loaded(2);
    let outcomes: unknown[] = [];
    await act(async () => {
      outcomes = await Promise.all([result.current.likeBack(like(1)), result.current.likeBack(like(1))]);
    });
    expect(mockLike).toHaveBeenCalledTimes(1);
    expect(mockLike).toHaveBeenCalledWith('u1');
    expect(outcomes).toEqual(expect.arrayContaining([{ kind: 'match' }, { kind: 'busy' }]));
    expect(track).toHaveBeenCalledWith('match_created');
    expect(result.current.likes.map((l) => l.id)).toEqual(['like-2']);
  });

  it('reports the your-turn limit and a paused profile, and keeps the row', async () => {
    const { result } = await loaded(1);
    mockLike.mockRejectedValueOnce(apiError(409, { code: 'YOUR_TURN_LIMIT', yourTurnCount: 6, cap: 6 }));
    let outcome: unknown;
    await act(async () => {
      outcome = await result.current.likeBack(like(1));
    });
    expect(outcome).toEqual({ kind: 'yourTurnLimit', count: 6, cap: 6 });

    mockLike.mockRejectedValueOnce(apiError(409, { code: 'PROFILE_PAUSED' }));
    await act(async () => {
      outcome = await result.current.likeBack(like(1));
    });
    expect(outcome).toEqual({ kind: 'paused' });
    expect(result.current.likes).toHaveLength(1);
  });

  it('"Not for me" passes on that person and removes the row; a failure keeps it', async () => {
    const { result } = await loaded(2);
    mockPass.mockResolvedValueOnce({ success: true });
    let ok: boolean | undefined;
    await act(async () => {
      ok = await result.current.pass(like(1));
    });
    expect(mockPass).toHaveBeenCalledWith('u1');
    expect(ok).toBe(true);
    expect(result.current.likes.map((l) => l.id)).toEqual(['like-2']);

    mockPass.mockRejectedValueOnce(new Error('offline'));
    await act(async () => {
      ok = await result.current.pass(like(2));
    });
    expect(ok).toBe(false);
    expect(result.current.likes.map((l) => l.id)).toEqual(['like-2']);
  });

  it('asks again for a user whose profile was dropped (404) when a later reload lists them', async () => {
    mockGetProfile.mockImplementation(async (id: string) => {
      if (id === 'u1') throw apiError(404);
      return person(id);
    });
    const { result } = await loaded(1);
    await act(async () => {
      result.current.requestProfiles(['u1']);
    });
    await waitFor(() => expect(result.current.likes).toEqual([]));
    expect(mockGetProfile).toHaveBeenCalledTimes(1);

    mockGetProfile.mockImplementation(async (id: string) => person(id));
    mockGetReceivedLikes.mockResolvedValue([like(1)]);
    await act(async () => {
      await result.current.reload();
    });
    await act(async () => {
      result.current.requestProfiles(['u1']);
    });
    await waitFor(() => expect(result.current.likers.u1).toEqual(person('u1')));
    expect(mockGetProfile).toHaveBeenCalledTimes(2);
  });

  it('ignores an older reload that resolves after a newer one', async () => {
    let resolveOld: (v: unknown) => void = () => undefined;
    mockGetReceivedLikes
      .mockImplementationOnce(() => new Promise((resolve) => (resolveOld = resolve)))
      .mockResolvedValueOnce([like(2)]);
    const { result } = renderHook(() => useReceivedLikes());
    let older: Promise<void> = Promise.resolve();
    act(() => {
      older = result.current.reload();
    });
    await act(async () => {
      await result.current.reload();
    });
    expect(result.current.likes.map((l) => l.id)).toEqual(['like-2']);
    await act(async () => {
      resolveOld([like(1)]);
      await older;
    });
    expect(result.current.likes.map((l) => l.id)).toEqual(['like-2']);
    expect(result.current.status).toBe('ready');
  });
});
