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
import { emitUserBlocked, resetSafetyEvents } from '../../../services/safetyEvents';
import { feedProfile, publicProfile } from './fixtures';

const loaded = async (ids: string[] = ['1', '2', '3'], remainingPicks = 5) => {
  mockGetFeed.mockResolvedValue({
    profiles: ids.map((id) => feedProfile(id)),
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

const undoApiError = (code: string) => ({ response: { status: 404, data: { code } } });

beforeEach(() => {
  jest.clearAllMocks();
  resetSafetyEvents();
  mockGetProfile.mockImplementation((id: string) => Promise.resolve(publicProfile(id)));
  mockLike.mockResolvedValue({ success: true, isMatch: false });
  mockPass.mockResolvedValue({ success: true });
  mockUndoAvailable.mockResolvedValue(false);
  mockUndoPass.mockResolvedValue(feedProfile('1'));
});

describe('useDiscoverDeck undo (T-120)', () => {
  it('offers nothing to undo before any pass', async () => {
    const { result } = await loaded();
    expect(result.current.canUndo).toBe(false);
  });

  it('offers undo after a pass, and puts the card back on top with the counts restored', async () => {
    const { result } = await loaded();
    act(() => result.current.pass(result.current.current!));
    expect(result.current.canUndo).toBe(true);
    expect(result.current).toMatchObject({ todayPosition: 7, seen: 1 });

    let outcome;
    await act(async () => {
      outcome = await result.current.undo();
    });

    expect(outcome).toEqual({ kind: 'restored' });
    expect(mockUndoPass).toHaveBeenCalledTimes(1);
    expect(result.current.current?.id).toBe('1');
    expect(result.current).toMatchObject({ todayPosition: 6, seen: 0, remainingPicks: 5 });
    expect(result.current.canUndo).toBe(false);
  });

  it('is one step: after an undo there is nothing more to undo', async () => {
    const { result } = await loaded();
    act(() => result.current.pass(result.current.current!));
    await act(async () => {
      await result.current.undo();
    });
    expect(result.current.canUndo).toBe(false);
  });

  it('does not duplicate a card that is already in the queue (it is moved to the top)', async () => {
    const { result } = await loaded();
    act(() => result.current.pass(result.current.current!));
    mockUndoPass.mockResolvedValue(feedProfile('3'));

    await act(async () => {
      await result.current.undo();
    });

    expect(result.current.current?.id).toBe('3');
    expect(result.current).toMatchObject({ seen: 1 });
    // 3 on top, then 2: the queue holds each person once
    act(() => result.current.removeProfile('3'));
    expect(result.current.current?.id).toBe('2');
    act(() => result.current.removeProfile('2'));
    expect(result.current.current).toBeNull();
  });

  it('never lets "seen" go below zero', async () => {
    const { result } = await loaded(['2']);
    mockUndoAvailable.mockResolvedValue(true);
    await waitFor(() => expect(result.current.canUndo).toBe(false));
    mockUndoPass.mockResolvedValue(feedProfile('9'));
    act(() => result.current.pass(result.current.current!));
    await act(async () => {
      await result.current.undo();
    });
    act(() => result.current.removeProfile('9'));
    expect(result.current.todayPosition).toBe(6);
  });

  it('a second tap while the undo is in flight does nothing', async () => {
    const { result } = await loaded();
    act(() => result.current.pass(result.current.current!));
    let resolve: (p: ReturnType<typeof feedProfile>) => void = () => undefined;
    mockUndoPass.mockReturnValue(new Promise((r) => (resolve = r)));

    let first!: Promise<unknown>;
    let second: unknown;
    await act(async () => {
      first = result.current.undo();
      second = await result.current.undo();
    });
    expect(second).toEqual({ kind: 'busy' });
    await act(async () => {
      resolve(feedProfile('1'));
      await first;
    });
    expect(mockUndoPass).toHaveBeenCalledTimes(1);
  });

  it('waits for the pass call to finish before asking the server to undo it', async () => {
    const order: string[] = [];
    let finishPass: () => void = () => undefined;
    mockPass.mockImplementation(
      () =>
        new Promise((r) => {
          finishPass = () => {
            order.push('pass');
            r({ success: true });
          };
        }),
    );
    mockUndoPass.mockImplementation(() => {
      order.push('undo');
      return Promise.resolve(feedProfile('1'));
    });
    const { result } = await loaded();
    act(() => result.current.pass(result.current.current!));

    let pending!: Promise<unknown>;
    await act(async () => {
      pending = result.current.undo();
      await new Promise((r) => setTimeout(r, 0));
      finishPass();
      await pending;
    });
    expect(order).toEqual(['pass', 'undo']);
  });

  it('a like clears the undo', async () => {
    const { result } = await loaded();
    act(() => result.current.pass(result.current.current!));
    expect(result.current.canUndo).toBe(true);
    await act(async () => {
      await result.current.like(result.current.current!);
    });
    expect(result.current.canUndo).toBe(false);
  });

  it('a failed like keeps the undo', async () => {
    mockLike.mockRejectedValue({ response: { status: 500 } });
    const { result } = await loaded();
    act(() => result.current.pass(result.current.current!));
    await act(async () => {
      await result.current.like(result.current.current!);
    });
    expect(result.current.canUndo).toBe(true);
  });

  it('blocking or reporting the passed person clears the undo; someone else does not', async () => {
    const { result } = await loaded();
    act(() => result.current.pass(result.current.current!));
    act(() => emitUserBlocked('3'));
    expect(result.current.canUndo).toBe(true);
    act(() => emitUserBlocked('1'));
    expect(result.current.canUndo).toBe(false);
  });

  it.each(['NOTHING_TO_UNDO', 'UNDO_UNAVAILABLE'])('%s hides the button and reports it as gone', async (code) => {
    mockUndoPass.mockRejectedValue(undoApiError(code));
    const { result } = await loaded();
    act(() => result.current.pass(result.current.current!));
    let outcome;
    await act(async () => {
      outcome = await result.current.undo();
    });
    expect(outcome).toEqual({ kind: 'unavailable' });
    expect(result.current.canUndo).toBe(false);
    expect(result.current.current?.id).toBe('2');
  });

  it('any other failure keeps the button and the deck as they were', async () => {
    mockUndoPass.mockRejectedValue({ response: { status: 500 } });
    const { result } = await loaded();
    act(() => result.current.pass(result.current.current!));
    let outcome;
    await act(async () => {
      outcome = await result.current.undo();
    });
    expect(outcome).toEqual({ kind: 'failed' });
    expect(result.current.canUndo).toBe(true);
    expect(result.current.current?.id).toBe('2');
  });

  describe('after an app restart', () => {
    it('learns availability from the server on load', async () => {
      mockUndoAvailable.mockResolvedValue(true);
      const { result } = await loaded();
      await waitFor(() => expect(result.current.canUndo).toBe(true));
      expect(mockUndoAvailable).toHaveBeenCalledTimes(1);
    });

    it('stays off when the server says no or the call fails', async () => {
      mockUndoAvailable.mockRejectedValue(new Error('offline'));
      const { result } = await loaded();
      await act(async () => {
        await new Promise((r) => setTimeout(r, 0));
      });
      expect(result.current.canUndo).toBe(false);
    });

    it('the server answer does not override a like made meanwhile', async () => {
      let answer: (v: boolean) => void = () => undefined;
      mockUndoAvailable.mockReturnValue(new Promise((r) => (answer = r)));
      const { result } = await loaded();
      await act(async () => {
        await result.current.like(result.current.current!);
        answer(true);
        await new Promise((r) => setTimeout(r, 0));
      });
      expect(result.current.canUndo).toBe(false);
    });
  });
});

describe('useDiscoverDeck undo follow-ups (T-170)', () => {
  it('shows the restored card even when no picks are left, and is done again after passing it', async () => {
    mockUndoAvailable.mockResolvedValue(true);
    const { result } = await loaded(['2', '3'], 0);
    expect(result.current.done).toBe(true);
    await waitFor(() => expect(result.current.canUndo).toBe(true));

    await act(async () => {
      await result.current.undo();
    });
    expect(result.current.current?.id).toBe('1');
    expect(result.current.remainingPicks).toBe(0);
    expect(result.current.done).toBe(false);

    act(() => result.current.pass(result.current.current!));
    expect(result.current.done).toBe(true);
  });

  it('is done again once the restored card is gone (removed), even though picks are 0', async () => {
    mockUndoAvailable.mockResolvedValue(true);
    const { result } = await loaded(['2', '3'], 0);
    await waitFor(() => expect(result.current.canUndo).toBe(true));
    await act(async () => {
      await result.current.undo();
    });
    expect(result.current.done).toBe(false);
    act(() => result.current.removeProfile('1'));
    expect(result.current.current?.id).toBe('2');
    expect(result.current.done).toBe(true);
  });

  it('after a restart a block event hides Undo and the server answer cannot bring it back', async () => {
    let answer: (v: boolean) => void = () => undefined;
    mockUndoAvailable.mockReturnValue(new Promise((r) => (answer = r)));
    const { result } = await loaded();
    act(() => emitUserBlocked('7'));
    await act(async () => {
      answer(true);
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(result.current.canUndo).toBe(false);
  });

  it('after a restart a block event drops an Undo the server had offered', async () => {
    mockUndoAvailable.mockResolvedValue(true);
    const { result } = await loaded();
    await waitFor(() => expect(result.current.canUndo).toBe(true));
    act(() => emitUserBlocked('7'));
    expect(result.current.canUndo).toBe(false);
  });
});
