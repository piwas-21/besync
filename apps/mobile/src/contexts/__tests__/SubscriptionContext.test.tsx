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
    mockStore.set(KEY1, String(Date.now()));
    mockSync.mockResolvedValue(active);
    render(tree());
    await waitFor(() => expect(mockSync).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(mockStore.has(KEY1)).toBe(false));
    expect(ctx.isPremium).toBe(true); // came from the server status
  });

  it('keeps pending and never grants Premium from the marker when the server says no', async () => {
    jest.useFakeTimers();
    try {
      mockStore.set(KEY1, String(Date.now()));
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
    mockStore.set(KEY1, String(Date.now() - 8 * 24 * 60 * 60 * 1000));
    render(tree());
    await waitFor(() => expect(mockStore.has(KEY1)).toBe(false));
    expect(mockSync).not.toHaveBeenCalled();
    expect(ctx.activationPending).toBe(false);
  });

  it('isolates the marker per user', async () => {
    mockStore.set(KEY1, String(Date.now()));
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
});
