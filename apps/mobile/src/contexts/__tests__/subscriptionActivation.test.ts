import { runActivationRound } from '../subscriptionActivation';
import type { SubscriptionStatus } from '../../api/subscription';

const active = { isPremium: true, isFrozen: false } as SubscriptionStatus;
const none = { isPremium: false, isFrozen: false } as SubscriptionStatus;
const paused = { isPremium: false, isFrozen: true } as SubscriptionStatus;
const confirms = (next: SubscriptionStatus | undefined) => !!next?.isPremium;
const sleep = jest.fn(() => Promise.resolve(undefined));

beforeEach(() => sleep.mockClear());

describe('runActivationRound', () => {
  it('confirms on the first sync that confirms, without reading or waiting', async () => {
    const sync = jest.fn(() => Promise.resolve(active));
    const read = jest.fn(() => Promise.resolve(undefined));
    await expect(runActivationRound({ sync, read, confirms, sleep })).resolves.toBe('confirmed');
    expect(sync).toHaveBeenCalledTimes(1);
    expect(read).not.toHaveBeenCalled();
    expect(sleep).not.toHaveBeenCalled();
  });

  it('syncs three times with 1s and 2s backoff, then reads once', async () => {
    const sync = jest.fn(() => Promise.resolve(none));
    const read = jest.fn(() => Promise.resolve(none));
    await expect(runActivationRound({ sync, read, confirms, sleep })).resolves.toBe('definiteNo');
    expect(sync).toHaveBeenCalledTimes(3);
    expect(sleep.mock.calls).toEqual([[1000], [2000]]);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('confirms from the last-resort read', async () => {
    const sync = jest.fn(() => Promise.reject(new Error('down')));
    const read = jest.fn(() => Promise.resolve(active));
    await expect(runActivationRound({ sync, read, confirms, sleep })).resolves.toBe('confirmed');
  });

  it('counts neither errors nor a paused pass as a definite no', async () => {
    const sync = jest
      .fn<Promise<SubscriptionStatus | undefined>, []>()
      .mockRejectedValueOnce(new Error('timeout'))
      .mockResolvedValueOnce(paused)
      .mockResolvedValueOnce(undefined);
    const read = jest.fn(() => Promise.resolve(undefined));
    await expect(runActivationRound({ sync, read, confirms, sleep })).resolves.toBe('unknown');
  });

  it('waits for each sync and its backoff before the next step, in order', async () => {
    const events: string[] = [];
    const slow = (label: string, value?: SubscriptionStatus) => async () => {
      events.push(`start:${label}`);
      await new Promise((done) => setTimeout(done, 0));
      events.push(`end:${label}`);
      return value;
    };
    const sync = jest.fn(slow('sync', none));
    const read = jest.fn(slow('read', none));
    const pause = jest.fn((ms: number) => {
      events.push(`sleep:${ms}`);
      return Promise.resolve();
    });

    await expect(runActivationRound({ sync, read, confirms, sleep: pause })).resolves.toBe(
      'definiteNo'
    );
    expect(events).toEqual([
      'start:sync',
      'end:sync',
      'sleep:1000',
      'start:sync',
      'end:sync',
      'sleep:2000',
      'start:sync',
      'end:sync',
      'start:read',
      'end:read',
    ]);
  });

  it('keeps a definite no from an early sync even when later syncs fail', async () => {
    const sync = jest
      .fn<Promise<SubscriptionStatus | undefined>, []>()
      .mockResolvedValueOnce(none)
      .mockRejectedValueOnce(new Error('timeout'))
      .mockResolvedValueOnce(paused);
    const read = jest.fn(() => Promise.resolve(undefined));
    await expect(runActivationRound({ sync, read, confirms, sleep })).resolves.toBe('definiteNo');
  });

  it('confirms on a later sync and stops there without reading', async () => {
    const sync = jest
      .fn<Promise<SubscriptionStatus | undefined>, []>()
      .mockResolvedValueOnce(none)
      .mockResolvedValueOnce(active);
    const read = jest.fn(() => Promise.resolve(undefined));
    await expect(runActivationRound({ sync, read, confirms, sleep })).resolves.toBe('confirmed');
    expect(sync).toHaveBeenCalledTimes(2);
    expect(sleep.mock.calls).toEqual([[1000]]);
    expect(read).not.toHaveBeenCalled();
  });
});
