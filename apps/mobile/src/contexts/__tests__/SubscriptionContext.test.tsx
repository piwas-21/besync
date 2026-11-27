import React from 'react';
import { Text } from 'react-native';
import { act, render, waitFor } from '@testing-library/react-native';

const mockStore = new Map<string, string>();
const mockStorage = {
  getItem: jest.fn(async (k: string) => (mockStore.has(k) ? (mockStore.get(k) as string) : null)),
  setItem: jest.fn(async (k: string, v: string) => void mockStore.set(k, v)),
  deleteItem: jest.fn(async (k: string) => void mockStore.delete(k)),
};
jest.mock('../../utils/storage', () => ({
  __esModule: true,
  storage: {
    getItem: (...a: [string]) => mockStorage.getItem(...a),
    setItem: (...a: [string, string]) => mockStorage.setItem(...a),
    deleteItem: (...a: [string]) => mockStorage.deleteItem(...a),
  },
}));

let mockUser: { id: string } | null = { id: 'user-1' };
jest.mock('../AuthContext', () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock('../../services/purchases', () => ({ retryPurchasesIdentity: jest.fn() }));

const mockSync = jest.fn();
const mockGetMe = jest.fn();
jest.mock('../../api/subscription', () => ({
  subscriptionApi: {
    sync: (...a: unknown[]) => mockSync(...a),
    getMe: (...a: unknown[]) => mockGetMe(...a),
    pause: jest.fn(),
    resume: jest.fn(),
  },
  getSubscriptionErrorMessage: () => 'error',
}));

import { SubscriptionProvider, useSubscription } from '../SubscriptionContext';

const KEY1 = 'besync.premium-pending.user-1';
const KEY2 = 'besync.premium-pending.user-2';
const marker = (savedAt = Date.now(), rounds = 0) => JSON.stringify({ savedAt, rounds });
const HOUR = 60 * 60 * 1000;
const active = { isPremium: true };
const inactive = { isPremium: false };

let ctx: ReturnType<typeof useSubscription>;
const Probe = () => {
  ctx = useSubscription();
  return <Text>{ctx.activationPending ? 'pending' : 'idle'}</Text>;
};
const tree = () => (
  <SubscriptionProvider>
    <Probe />
  </SubscriptionProvider>
);

beforeEach(() => {
  mockStore.clear();
  jest.clearAllMocks();
  mockUser = { id: 'user-1' };
  mockGetMe.mockResolvedValue(inactive);
  mockSync.mockResolvedValue(inactive);
});

describe('SubscriptionContext pending marker', () => {
  it('persists the marker when a purchase becomes pending', async () => {
    let resolveSync: (v: unknown) => void = () => undefined;
    mockSync.mockReturnValue(new Promise((r) => (resolveSync = r)));
    render(tree());
    await waitFor(() => expect(mockGetMe).toHaveBeenCalled());
    let done: Promise<boolean> = Promise.resolve(false);
    act(() => {
      done = ctx.activateAfterPurchase();
    });
    await waitFor(() => expect(mockStore.has(KEY1)).toBe(true));
    expect(ctx.activationPending).toBe(true);
    await act(async () => {
      resolveSync(active);
      await done;
    });
  });

  it('clears the marker once the server confirms an active pass', async () => {
    mockSync.mockResolvedValue(active);
    render(tree());
    await waitFor(() => expect(mockGetMe).toHaveBeenCalled());
    let ok = false;
    await act(async () => {
      ok = await ctx.activateAfterPurchase();
    });
    expect(ok).toBe(true);
    expect(mockStore.has(KEY1)).toBe(false);
    expect(ctx.activationPending).toBe(false);
  });

  it('restores the marker on mount, flags pending and retries via the server only', async () => {
    mockStore.set(KEY1, marker());
    mockSync.mockResolvedValue(active);
    render(tree());
    await waitFor(() => expect(mockSync).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(mockStore.has(KEY1)).toBe(false));
    expect(ctx.isPremium).toBe(true); // came from the server status
  });

  it('keeps pending and never grants Premium from the marker when the server says no', async () => {
    jest.useFakeTimers();
    try {
      mockStore.set(KEY1, marker());
      render(tree());
      await act(async () => {
        await jest.advanceTimersByTimeAsync(10000);
      });
      expect(mockSync).toHaveBeenCalledTimes(3);
      expect(ctx.isPremium).toBe(false);
      expect(ctx.activationPending).toBe(true);
      expect(mockStore.has(KEY1)).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });

  it('drops an expired marker without retrying', async () => {
    mockStore.set(KEY1, marker(Date.now() - 49 * HOUR));
    render(tree());
    await waitFor(() => expect(mockStore.has(KEY1)).toBe(false));
    expect(mockSync).not.toHaveBeenCalled();
    expect(ctx.activationPending).toBe(false);
  });

  it('isolates the marker per user', async () => {
    mockStore.set(KEY1, marker());
    mockUser = { id: 'user-2' };
    render(tree());
    await waitFor(() => expect(mockGetMe).toHaveBeenCalled());
    await act(async () => undefined);
    expect(mockSync).not.toHaveBeenCalled();
    expect(ctx.activationPending).toBe(false);
    expect(mockStore.has(KEY1)).toBe(true);
    expect(mockStore.has(KEY2)).toBe(false);
  });

  it('tolerates storage errors in the purchase flow', async () => {
    mockStorage.getItem.mockRejectedValueOnce(new Error('boom'));
    mockStorage.setItem.mockRejectedValueOnce(new Error('boom'));
    mockStorage.deleteItem.mockRejectedValueOnce(new Error('boom'));
    mockSync.mockResolvedValue(active);
    render(tree());
    await waitFor(() => expect(mockGetMe).toHaveBeenCalled());
    let ok = false;
    await act(async () => {
      ok = await ctx.activateAfterPurchase();
    });
    expect(ok).toBe(true);
    expect(ctx.activationPending).toBe(false);
  });

  it('still restores a 47h old marker', async () => {
    mockStore.set(KEY1, marker(Date.now() - 47 * HOUR));
    mockSync.mockResolvedValue(active);
    render(tree());
    await waitFor(() => expect(mockSync).toHaveBeenCalledTimes(1));
  });

  it('treats a future-dated marker as expired', async () => {
    mockStore.set(KEY1, marker(Date.now() + 2 * HOUR));
    render(tree());
    await waitFor(() => expect(mockStore.has(KEY1)).toBe(false));
    expect(mockSync).not.toHaveBeenCalled();
    expect(ctx.activationPending).toBe(false);
  });

  const runRound = async (fn: () => Promise<boolean>) => {
    await act(async () => {
      const p = fn();
      await jest.advanceTimersByTimeAsync(10000);
      await p;
    });
  };
  const storedRounds = () => JSON.parse(mockStore.get(KEY1) as string).rounds as number;
  const settle = () =>
    act(async () => {
      await jest.advanceTimersByTimeAsync(0);
    });

  it('keeps marker and pending after an offline purchase round and an offline Retry', async () => {
    jest.useFakeTimers();
    try {
      mockSync.mockRejectedValue(new Error('offline'));
      mockGetMe.mockRejectedValue(new Error('offline'));
      render(tree());
      await settle();
      await runRound(() => ctx.activateAfterPurchase());
      await runRound(() => ctx.retryActivation());
      expect(storedRounds()).toBe(0);
      expect(ctx.activationPending).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });

  it('counts two definite not-entitled answers in one launch once', async () => {
    jest.useFakeTimers();
    try {
      render(tree());
      await settle();
      await runRound(() => ctx.activateAfterPurchase());
      await runRound(() => ctx.retryActivation());
      await runRound(() => ctx.retryActivation());
      expect(storedRounds()).toBe(1);
      expect(ctx.activationPending).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });

  it('gives up only with 2 counted rounds across launches and a marker >= 24h old', async () => {
    jest.useFakeTimers();
    try {
      // Launch 1: the purchase round counts (rounds 1) and the marker is fresh.
      const launch1 = render(tree());
      await settle();
      await runRound(() => ctx.activateAfterPurchase());
      expect(storedRounds()).toBe(1);
      launch1.unmount();

      // Launch 2, marker only 1h old: second counted round, too young to give up.
      mockStore.set(KEY1, marker(Date.now() - HOUR, 1));
      const launch2 = render(tree());
      await act(async () => {
        await jest.advanceTimersByTimeAsync(10000);
      });
      expect(storedRounds()).toBe(2);
      expect(ctx.activationPending).toBe(true);
      launch2.unmount();

      // Launch 3, marker 25h old with 2 counted rounds already: this launch's round gives up.
      mockStore.set(KEY1, marker(Date.now() - 25 * HOUR, 2));
      render(tree());
      await act(async () => {
        await jest.advanceTimersByTimeAsync(10000);
      });
      expect(mockStore.has(KEY1)).toBe(false);
      expect(ctx.activationPending).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });

  it('treats a missing marker as zero rounds and re-saves it', async () => {
    jest.useFakeTimers();
    try {
      render(tree());
      await settle();
      mockStorage.getItem.mockResolvedValueOnce(null);
      await runRound(() => ctx.activateAfterPurchase());
      expect(storedRounds()).toBe(1);
      expect(ctx.activationPending).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });

  it('does not carry pending or a stored marker over when the user changes in a mounted provider', async () => {
    mockStore.set(KEY1, marker());
    mockSync.mockResolvedValue(active);
    const view = render(tree());
    await waitFor(() => expect(mockSync).toHaveBeenCalledTimes(1));
    mockStore.set(KEY1, marker());
    mockSync.mockClear();
    mockUser = { id: 'user-2' };
    view.rerender(tree());
    await waitFor(() => expect(mockGetMe).toHaveBeenCalledTimes(2));
    await act(async () => undefined);
    expect(mockSync).not.toHaveBeenCalled();
    expect(ctx.activationPending).toBe(false);
    expect(mockStore.has(KEY1)).toBe(true);
  });

  it('does not let the next user join the previous user retry', async () => {
    mockStore.set(KEY1, marker());
    mockSync.mockReturnValue(new Promise(() => undefined)); // A's retry never settles
    const view = render(tree());
    await waitFor(() => expect(mockSync).toHaveBeenCalledTimes(1));
    mockUser = { id: 'user-2' };
    view.rerender(tree());
    await act(async () => undefined);
    mockSync.mockResolvedValue(active);
    let ok = false;
    await act(async () => {
      ok = await ctx.retryActivation();
    });
    expect(ok).toBe(true);
    expect(mockSync).toHaveBeenCalledTimes(2);
  });

  const frozen = (remainingDays: number) => ({ isPremium: false, isFrozen: true, remainingDays, expiresAt: null });

  it('keeps the marker when a paused pass did not grow compared with before the purchase', async () => {
    mockGetMe.mockResolvedValue(frozen(10));
    render(tree());
    await waitFor(() => expect(mockGetMe).toHaveBeenCalled());
    mockSync.mockResolvedValue(frozen(10));
    let ok = true;
    await act(async () => {
      ok = await ctx.activateAfterPurchase();
    });
    expect(ok).toBe(false);
    expect(mockStore.has(KEY1)).toBe(true);
    expect(ctx.activationPending).toBe(true);
  });

  it('clears the marker when a paused pass grew compared with before the purchase', async () => {
    mockGetMe.mockResolvedValue(frozen(10));
    render(tree());
    await waitFor(() => expect(ctx.status?.remainingDays).toBe(10));
    mockSync.mockResolvedValue(frozen(40));
    let ok = false;
    await act(async () => {
      ok = await ctx.activateAfterPurchase();
    });
    expect(ok).toBe(true);
    expect(mockStore.has(KEY1)).toBe(false);
    expect(ctx.activationPending).toBe(false);
  });

  it('does not clear a restored marker on a paused pass alone (no baseline after a restart)', async () => {
    mockStore.set(KEY1, marker());
    mockSync.mockResolvedValue(frozen(40));
    mockGetMe.mockResolvedValue(frozen(40));
    render(tree());
    await waitFor(() => expect(mockSync).toHaveBeenCalled());
    await act(async () => {
      await ctx.retryActivation();
    });
    expect(mockStore.has(KEY1)).toBe(true);
  });

  it('syncAfterPurchase settles the marker for a grown paused pass but not for an unchanged one', async () => {
    mockGetMe.mockResolvedValue(frozen(10));
    render(tree());
    await waitFor(() => expect(ctx.status?.remainingDays).toBe(10));
    mockSync.mockResolvedValue(inactive);
    await act(async () => {
      await ctx.activateAfterPurchase();
    });
    expect(mockStore.has(KEY1)).toBe(true);
    mockSync.mockResolvedValue(frozen(10));
    await act(async () => {
      await ctx.syncAfterPurchase();
    });
    expect(mockStore.has(KEY1)).toBe(true);
    mockSync.mockResolvedValue(frozen(40));
    await act(async () => {
      await ctx.syncAfterPurchase();
    });
    expect(mockStore.has(KEY1)).toBe(false);
  });
});
