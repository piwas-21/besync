import { runActivationRound } from '../subscriptionActivation';
import type { SubscriptionStatus } from '../../api/subscription';

const active = { isPremium: true, isFrozen: false } as SubscriptionStatus;
const none = { isPremium: false, isFrozen: false } as SubscriptionStatus;
const paused = { isPremium: false, isFrozen: true } as SubscriptionStatus;
const confirms = (next: SubscriptionStatus | undefined) => !!next?.isPremium;
const sleep = jest.fn(async () => undefined);

beforeEach(() => sleep.mockClear());

describe('runActivationRound', () => {
  it('confirms on the first sync that confirms, without reading or waiting', async () => {
    const sync = jest.fn(async () => active);
    const read = jest.fn(async () => undefined);
    await expect(runActivationRound({ sync, read, confirms, sleep })).resolves.toBe('confirmed');
    expect(sync).toHaveBeenCalledTimes(1);
    expect(read).not.toHaveBeenCalled();
    expect(sleep).not.toHaveBeenCalled();
  });

  it('syncs three times with 1s and 2s backoff, then reads once', async () => {
    const sync = jest.fn(async () => none);
    const read = jest.fn(async () => none);
    await expect(runActivationRound({ sync, read, confirms, sleep })).resolves.toBe('definiteNo');
    expect(sync).toHaveBeenCalledTimes(3);
    expect(sleep.mock.calls).toEqual([[1000], [2000]]);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('confirms from the last-resort read', async () => {
    const sync = jest.fn(async () => {
      throw new Error('down');
    });
    const read = jest.fn(async () => active);
    await expect(runActivationRound({ sync, read, confirms, sleep })).resolves.toBe('confirmed');
  });

  it('counts neither errors nor a paused pass as a definite no', async () => {
    const sync = jest
      .fn<Promise<SubscriptionStatus | undefined>, []>()
      .mockRejectedValueOnce(new Error('timeout'))
      .mockResolvedValueOnce(paused)
      .mockResolvedValueOnce(undefined);
    const read = jest.fn(async () => undefined);
    await expect(runActivationRound({ sync, read, confirms, sleep })).resolves.toBe('unknown');
  });
});
