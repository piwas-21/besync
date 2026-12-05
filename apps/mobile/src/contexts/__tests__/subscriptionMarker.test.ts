const mockStore = new Map<string, string>();
const mockFail = { get: false, set: false, delete: false };
jest.mock('../../utils/storage', () => ({
  __esModule: true,
  storage: {
    getItem: (k: string) =>
      mockFail.get ? Promise.reject(new Error('read')) : Promise.resolve(mockStore.get(k) ?? null),
    setItem: (k: string, v: string) => {
      if (mockFail.set) return Promise.reject(new Error('write'));
      mockStore.set(k, v);
      return Promise.resolve();
    },
    deleteItem: (k: string) => {
      if (mockFail.delete) return Promise.reject(new Error('delete'));
      mockStore.delete(k);
      return Promise.resolve();
    },
  },
}));

import {
  clearPendingActivationMarker,
  nextRound,
  passGrew,
  readPendingMarker,
  writeMarker,
} from '../subscriptionMarker';
import type { SubscriptionStatus } from '../../api/subscription';

const HOUR = 60 * 60 * 1000;
const status = (over: Partial<SubscriptionStatus>): SubscriptionStatus =>
  ({
    isPremium: false,
    isFrozen: true,
    expiresAt: null,
    remainingDays: null,
    freezesLeft: 1,
    ...over,
  }) as SubscriptionStatus;

beforeEach(() => {
  mockStore.clear();
  mockFail.get = false;
  mockFail.set = false;
  mockFail.delete = false;
});

describe('passGrew', () => {
  it('needs a baseline', () => {
    expect(passGrew(null, status({ remainingDays: 9 }))).toBe(false);
  });
  it('is true when the remaining days grew', () => {
    expect(passGrew(status({ remainingDays: 3 }), status({ remainingDays: 9 }))).toBe(true);
  });
  it('is true when the expiry moved later', () => {
    expect(
      passGrew(
        status({ expiresAt: '2026-01-01T00:00:00Z' }),
        status({ expiresAt: '2026-02-01T00:00:00Z' })
      )
    ).toBe(true);
  });
  it('is false when nothing grew or a date is missing', () => {
    expect(passGrew(status({ remainingDays: 9 }), status({ remainingDays: 9 }))).toBe(false);
    expect(
      passGrew(status({ expiresAt: null }), status({ expiresAt: '2026-02-01T00:00:00Z' }))
    ).toBe(false);
  });
});

describe('nextRound', () => {
  const now = 100 * HOUR;
  it('starts a missing marker from zero at now', () => {
    expect(nextRound(null, now)).toEqual({ savedAt: now, rounds: 1, giveUp: false });
  });
  it('gives up only with two rounds and a marker at least 24h old', () => {
    expect(nextRound({ savedAt: now - 24 * HOUR, rounds: 1 }, now).giveUp).toBe(true);
    expect(nextRound({ savedAt: now - 23 * HOUR, rounds: 1 }, now).giveUp).toBe(false);
    expect(nextRound({ savedAt: now - 30 * HOUR, rounds: 0 }, now).giveUp).toBe(false);
  });
});

describe('marker storage', () => {
  it('writes, reads and clears a marker under a SecureStore-safe key', async () => {
    const marker = { savedAt: Date.now(), rounds: 1 };
    await writeMarker('a b/c', marker);
    expect([...mockStore.keys()]).toEqual(['besync.premium-pending.a_b_c']);
    await expect(readPendingMarker('a b/c')).resolves.toEqual(marker);
    await clearPendingActivationMarker('a b/c');
    await expect(readPendingMarker('a b/c')).resolves.toBeNull();
  });

  it('drops expired, future-dated and unreadable markers', async () => {
    const key = 'besync.premium-pending.u';
    for (const raw of [
      JSON.stringify({ savedAt: Date.now() - 49 * HOUR, rounds: 0 }),
      JSON.stringify({ savedAt: Date.now() + HOUR, rounds: 0 }),
      'not json',
      JSON.stringify({ rounds: 1 }),
    ]) {
      mockStore.set(key, raw);
      await expect(readPendingMarker('u')).resolves.toBeNull();
      expect(mockStore.has(key)).toBe(false);
    }
  });

  it('treats a negative round count as zero', async () => {
    mockStore.set('besync.premium-pending.u', JSON.stringify({ savedAt: Date.now(), rounds: -2 }));
    await expect(readPendingMarker('u')).resolves.toMatchObject({ rounds: 0 });
  });

  it('never throws on storage failures', async () => {
    mockFail.get = true;
    mockFail.set = true;
    mockFail.delete = true;
    await expect(readPendingMarker('u')).resolves.toBeNull();
    await expect(writeMarker('u', { savedAt: 1, rounds: 0 })).resolves.toBeUndefined();
    await expect(clearPendingActivationMarker('u')).resolves.toBeUndefined();
  });
});
