/**
 * The server's daily like allowance (T-197): a 429 DAILY_LIKES_REACHED from like turns the deck
 * into the "That's today's set" state (done, no picks left) instead of a generic error.
 */

import { act, renderHook, waitFor } from '@testing-library/react-native';

const mockGetFeed = jest.fn();
const mockLike = jest.fn();
const mockPass = jest.fn();
const mockUndoPass = jest.fn();
const mockUndoAvailable = jest.fn();
const mockGetProfile = jest.fn();

jest.mock('../../../api/discover', () => ({
  discoveryApi: {
    getFeed: (...a: unknown[]) => mockGetFeed(...a),
    like: (...a: unknown[]) => mockLike(...a),
    pass: (...a: unknown[]) => mockPass(...a),
    undoPass: (...a: unknown[]) => mockUndoPass(...a),
    getUndoAvailability: (...a: unknown[]) => mockUndoAvailable(...a),
  },
  NOTHING_TO_UNDO: 'NOTHING_TO_UNDO',
  UNDO_UNAVAILABLE: 'UNDO_UNAVAILABLE',
}));
jest.mock('../../../api/profile', () => ({
  profileApi: { getProfile: (...a: unknown[]) => mockGetProfile(...a) },
}));
jest.mock('../../../services/analytics', () => ({ track: jest.fn() }));

import { useDiscoverDeck } from '../useDiscoverDeck';
import { feedProfile, publicProfile } from './fixtures';

const apiError = (status: number, data: unknown) => ({ response: { status, data } });
const dailyLimitError = () =>
  apiError(429, { statusCode: 429, code: 'DAILY_LIKES_REACHED', dailyLimit: 10 });

const loaded = async (remainingPicks: number) => {
  mockGetFeed.mockResolvedValue({
    profiles: ['1', '2', '3'].map((id) => feedProfile(id)),
    remainingPicks,
    dailyLimit: 10,
  });
  const hook = renderHook(() => useDiscoverDeck());
  await waitFor(() => expect(hook.result.current.status).toBe('ready'));
  await waitFor(() => expect(hook.result.current.detail).not.toBeNull());
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return hook;
};

beforeEach(() => {
  jest.clearAllMocks();
  mockGetProfile.mockImplementation((id: string) => Promise.resolve(publicProfile(id)));
  mockPass.mockResolvedValue({ success: true });
  mockUndoAvailable.mockResolvedValue(false);
});

describe('useDiscoverDeck: 429 DAILY_LIKES_REACHED', () => {
  it('sets the picks to 0 so the deck is done, and reports a dailyLimit outcome (not "failed")', async () => {
    mockLike.mockRejectedValue(dailyLimitError());
    const { result } = await loaded(4); // the client thought 4 picks were left (older feed, other device)

    let outcome;
    await act(async () => {
      outcome = await result.current.like(result.current.current!);
    });

    expect(outcome).toEqual({ kind: 'dailyLimit' });
    expect(result.current.remainingPicks).toBe(0);
    expect(result.current.done).toBe(true);
  });

  it('keeps the card in the queue (nothing was sent) and does not count it as seen', async () => {
    mockLike.mockRejectedValue(dailyLimitError());
    const { result } = await loaded(4);

    await act(async () => {
      await result.current.like(result.current.current!);
    });

    expect(result.current.current?.id).toBe('1');
    expect(result.current.seen).toBe(0);
  });

  it('also ends a deck that showed a restored card after an undo', async () => {
    mockLike.mockRejectedValue(dailyLimitError());
    mockUndoPass.mockResolvedValue(feedProfile('2'));
    const { result } = await loaded(0); // no picks, but the undo restores a card on top
    await act(async () => {
      result.current.pass(result.current.current!);
    });
    await act(async () => {
      await result.current.undo();
    });
    expect(result.current.done).toBe(false); // restored card is shown while picks are 0

    await act(async () => {
      await result.current.like(result.current.current!);
    });

    expect(result.current.done).toBe(true);
  });

  it('a 429 without the code (a generic rate limit) is still just "failed"', async () => {
    mockLike.mockRejectedValue(apiError(429, { statusCode: 429, message: 'Too Many Requests' }));
    const { result } = await loaded(4);

    let outcome;
    await act(async () => {
      outcome = await result.current.like(result.current.current!);
    });

    expect(outcome).toEqual({ kind: 'failed' });
    expect(result.current.remainingPicks).toBe(4);
    expect(result.current.done).toBe(false);
  });

  it('the same code with another status is not treated as the limit', async () => {
    mockLike.mockRejectedValue(apiError(400, { code: 'DAILY_LIKES_REACHED' }));
    const { result } = await loaded(4);

    let outcome;
    await act(async () => {
      outcome = await result.current.like(result.current.current!);
    });

    expect(outcome).toEqual({ kind: 'failed' });
  });
});
