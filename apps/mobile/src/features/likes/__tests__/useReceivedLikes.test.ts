import { act, renderHook } from '@testing-library/react-native';

const mockGetSummary = jest.fn();
const mockGetReceived = jest.fn();
const mockLike = jest.fn();
const mockDismiss = jest.fn();
const mockGetProfile = jest.fn();
const mockGetMyProfile = jest.fn();
jest.mock('../../../api/likes', () => ({
  likesApi: {
    getSummary: (...a: unknown[]) => mockGetSummary(...a),
    getReceived: (...a: unknown[]) => mockGetReceived(...a),
    dismiss: (...a: unknown[]) => mockDismiss(...a),
  },
}));
jest.mock('../../../api/discover', () => ({
  discoveryApi: {
    like: (...a: unknown[]) => mockLike(...a),
  },
}));
jest.mock('../../../api/profile', () => ({
  profileApi: {
    getProfile: (...a: unknown[]) => mockGetProfile(...a),
    getMyProfile: (...a: unknown[]) => mockGetMyProfile(...a),
  },
}));
jest.mock('../../../services/analytics', () => ({ track: jest.fn() }));

import { useReceivedLikes } from '../useReceivedLikes';
import { track } from '../../../services/analytics';

const like = (n: number) => ({
  id: `like-${n}`,
  fromUserId: `u${n}`,
  createdAt: '2026-11-28T10:00:00.000Z',
  expiresAt: '2026-12-01T10:00:00.000Z',
  target: null,
  note: null,
  liker: { id: `u${n}`, displayName: `Person ${n}`, age: 30, photoUrl: null, verified: false },
});
const apiError = (status: number, data: object = {}) => ({ response: { status, data } });

async function loaded(count: number) {
  mockGetSummary.mockResolvedValue({ count, identityVisible: true, items: [] });
  mockGetReceived.mockResolvedValue(Array.from({ length: count }, (_, i) => like(i + 1)));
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
  });

  it('loads the people for a pass holder and never fetches a profile', async () => {
    const { result } = await loaded(2);
    expect(result.current.status).toBe('premium');
    expect(result.current.likes.map((l) => l.id)).toEqual(['like-1', 'like-2']);
    expect(result.current.likes[0]!.liker.displayName).toBe('Person 1');
    expect(mockGetProfile).not.toHaveBeenCalled();
  });

  it('is free (summary only, no list call) without a pass', async () => {
    mockGetSummary.mockResolvedValue({ count: 2, identityVisible: false, items: [{ target: null }, { target: null }] });
    const { result } = renderHook(() => useReceivedLikes());
    await act(async () => {
      await result.current.reload();
    });
    expect(result.current.status).toBe('free');
    expect(result.current.summary?.count).toBe(2);
    expect(result.current.likes).toEqual([]);
    expect(mockGetReceived).not.toHaveBeenCalled();
  });

  it('falls back to free on 403 PREMIUM_REQUIRED from the list', async () => {
    mockGetSummary.mockResolvedValue({ count: 1, identityVisible: true, items: [{ target: null }] });
    mockGetReceived.mockRejectedValue(apiError(403, { code: 'PREMIUM_REQUIRED' }));
    const { result } = renderHook(() => useReceivedLikes());
    await act(async () => {
      await result.current.reload();
    });
    expect(result.current.status).toBe('free');
    expect(result.current.summary?.count).toBe(1);
  });

  it('shows an error on other failures, from the summary or the list', async () => {
    mockGetSummary.mockRejectedValue(apiError(500));
    const { result } = renderHook(() => useReceivedLikes());
    await act(async () => {
      await result.current.reload();
    });
    expect(result.current.status).toBe('error');

    mockGetSummary.mockResolvedValue({ count: 1, identityVisible: true, items: [] });
    mockGetReceived.mockRejectedValue(apiError(500));
    await act(async () => {
      await result.current.reload();
    });
    expect(result.current.status).toBe('error');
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

  it('reports the daily limit on a 429 DAILY_LIKES_REACHED and keeps the row (T-197)', async () => {
    const { result } = await loaded(1);
    mockLike.mockRejectedValueOnce(apiError(429, { code: 'DAILY_LIKES_REACHED', dailyLimit: 10 }));
    let outcome: unknown;
    await act(async () => {
      outcome = await result.current.likeBack(like(1));
    });
    expect(outcome).toEqual({ kind: 'dailyLimit' });
    expect(result.current.likes).toHaveLength(1);
  });

  it('drops the row when the person is gone (404 on like back)', async () => {
    const { result } = await loaded(1);
    mockLike.mockRejectedValueOnce(apiError(404));
    let outcome: unknown;
    await act(async () => {
      outcome = await result.current.likeBack(like(1));
    });
    expect(outcome).toEqual({ kind: 'unavailable' });
    expect(result.current.likes).toEqual([]);
  });

  it('"Not for me" dismisses that like and removes the row; a failure keeps it', async () => {
    const { result } = await loaded(2);
    mockDismiss.mockResolvedValueOnce(undefined);
    let ok: boolean | undefined;
    await act(async () => {
      ok = await result.current.pass(like(1));
    });
    expect(mockDismiss).toHaveBeenCalledWith('like-1');
    expect(ok).toBe(true);
    expect(result.current.likes.map((l) => l.id)).toEqual(['like-2']);

    mockDismiss.mockRejectedValueOnce(new Error('offline'));
    await act(async () => {
      ok = await result.current.pass(like(2));
    });
    expect(ok).toBe(false);
    expect(result.current.likes.map((l) => l.id)).toEqual(['like-2']);
  });

  it('ignores an older reload that resolves after a newer one', async () => {
    let resolveOld: (v: unknown) => void = () => undefined;
    mockGetSummary
      .mockImplementationOnce(() => new Promise((resolve) => (resolveOld = resolve)))
      .mockResolvedValueOnce({ count: 1, identityVisible: true, items: [] });
    mockGetReceived.mockResolvedValue([like(2)]);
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
      resolveOld({ count: 0, identityVisible: false, items: [] });
      await older;
    });
    expect(result.current.likes.map((l) => l.id)).toEqual(['like-2']);
    expect(result.current.status).toBe('premium');
  });
});
