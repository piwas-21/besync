import type { Subscription } from '../../../../prisma/generated/prisma/client';
import { SubscriptionStatus, SubscriptionTier } from '../../../../prisma/generated/prisma/enums';
import { DAY_MS } from '../subscription.utils';
import { relay } from './entitlement-layout';
import type { EntitlementTx, Pass } from './entitlement.types';

const T0 = new Date('2026-01-01T00:00:00.000Z');

function pass(id: string, createdAt: string, remMs: number): Pass {
  const row = {
    id,
    createdAt: new Date(createdAt),
    tier: SubscriptionTier.MONTHLY,
  } as Subscription;
  return { row, remMs };
}

/** A tx that records how many writes are in flight at once (one connection: must stay 1). */
function fakeTx() {
  const events: string[] = [];
  let inFlight = 0;
  const update = jest.fn(async ({ where, data }: { where: { id: string }; data: object }) => {
    inFlight += 1;
    events.push(`start:${where.id}:inFlight=${inFlight}`);
    // Later passes settle first: relay must still return the rows in purchase order.
    await new Promise((done) => setTimeout(done, where.id === 'early' ? 5 : 0));
    inFlight -= 1;
    events.push(`end:${where.id}`);
    return { id: where.id, tier: SubscriptionTier.MONTHLY, ...data } as Subscription;
  });
  const updateMany = jest.fn(async () => {
    events.push('updateMany');
    return { count: 0 };
  });
  const userUpdate = jest.fn(async () => {
    events.push('user');
  });
  const tx = {
    subscription: { update, updateMany },
    user: { update: userUpdate },
  } as unknown as EntitlementTx;
  return { tx, update, updateMany, userUpdate, events };
}

describe('relay', () => {
  it('lays live passes back to back from now and expires spent ones in one statement', async () => {
    const { tx, update, updateMany, userUpdate, events } = fakeTx();
    const passes = [
      pass('late', '2025-12-03T00:00:00Z', 3 * DAY_MS),
      pass('spent', '2025-12-02T00:00:00Z', 0),
      pass('spent2', '2025-12-02T12:00:00Z', -1),
      pass('early', '2025-12-01T00:00:00Z', 1.5 * DAY_MS),
    ];

    const kept = await relay(tx, 'u1', passes, null, T0);

    expect(update).toHaveBeenCalledTimes(2);
    expect(update).toHaveBeenCalledWith({
      where: { id: 'early' },
      data: {
        startDate: T0,
        endDate: new Date(T0.getTime() + 1.5 * DAY_MS),
        remainingDays: 2,
        isFrozen: false,
        frozenAt: null,
        status: SubscriptionStatus.ACTIVE,
      },
    });
    expect(update).toHaveBeenCalledWith({
      where: { id: 'late' },
      data: {
        startDate: new Date(T0.getTime() + 1.5 * DAY_MS),
        endDate: new Date(T0.getTime() + 4.5 * DAY_MS),
        remainingDays: 3,
        isFrozen: false,
        frozenAt: null,
        status: SubscriptionStatus.ACTIVE,
      },
    });
    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['spent', 'spent2'] } },
      data: {
        status: SubscriptionStatus.EXPIRED,
        isFrozen: false,
        frozenAt: null,
        startDate: T0,
        endDate: T0,
        remainingDays: 0,
      },
    });
    // Rows come back in purchase order even though 'early' settled last.
    expect(kept.map((row) => row.id)).toEqual(['early', 'late']);
    // The user aggregate is written only after every pass write has settled.
    expect(events.at(-1)).toBe('user');
    expect(events.indexOf('user')).toBeGreaterThan(events.indexOf('end:early'));
    expect(userUpdate).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: {
        subscriptionTier: SubscriptionTier.MONTHLY,
        subscriptionExpires: new Date(T0.getTime() + 4.5 * DAY_MS),
      },
    });
  });

  it('skips the expiry statement when every pass is live', async () => {
    const { tx, updateMany } = fakeTx();

    await relay(tx, 'u1', [pass('a', '2025-12-01T00:00:00Z', DAY_MS)], null, T0);

    expect(updateMany).not.toHaveBeenCalled();
  });

  it('freezes the windows from frozenAt and clears the expiry while paused', async () => {
    const { tx, update, userUpdate } = fakeTx();
    const frozenAt = new Date('2026-02-01T00:00:00Z');

    await relay(tx, 'u1', [pass('p', '2025-12-01T00:00:00Z', DAY_MS)], frozenAt, T0);

    expect(update).toHaveBeenCalledWith({
      where: { id: 'p' },
      data: {
        startDate: frozenAt,
        endDate: new Date(frozenAt.getTime() + DAY_MS),
        remainingDays: 1,
        isFrozen: true,
        frozenAt,
        status: SubscriptionStatus.FROZEN,
      },
    });
    expect(userUpdate).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { subscriptionTier: SubscriptionTier.MONTHLY, subscriptionExpires: null },
    });
  });

  it('drops the user to FREE when no pass has time left', async () => {
    const { tx, userUpdate } = fakeTx();

    const kept = await relay(tx, 'u1', [pass('gone', '2025-12-01T00:00:00Z', 0)], null, T0);

    expect(kept).toEqual([]);
    expect(userUpdate).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { subscriptionTier: SubscriptionTier.FREE, subscriptionExpires: null },
    });
  });

  it('fails and leaves the user row untouched when a pass write fails', async () => {
    const { tx, update, userUpdate } = fakeTx();
    update.mockRejectedValueOnce(new Error('db down'));

    await expect(
      relay(
        tx,
        'u1',
        [pass('a', '2025-12-01T00:00:00Z', DAY_MS), pass('b', '2025-12-02T00:00:00Z', DAY_MS)],
        null,
        T0
      )
    ).rejects.toThrow('db down');
    expect(userUpdate).not.toHaveBeenCalled();
  });

  it('fails and leaves the user row untouched when the expiry statement fails', async () => {
    const { tx, updateMany, userUpdate } = fakeTx();
    updateMany.mockRejectedValueOnce(new Error('db down'));

    await expect(
      relay(tx, 'u1', [pass('gone', '2025-12-01T00:00:00Z', 0)], null, T0)
    ).rejects.toThrow('db down');
    expect(userUpdate).not.toHaveBeenCalled();
  });

  it('sends one statement at a time on the transaction connection, in purchase order', async () => {
    const { tx, events } = fakeTx();

    await relay(
      tx,
      'u1',
      [
        pass('late', '2025-12-03T00:00:00Z', DAY_MS),
        pass('spent', '2025-12-02T00:00:00Z', 0),
        pass('early', '2025-12-01T00:00:00Z', DAY_MS),
      ],
      null,
      T0
    );

    expect(events).toEqual([
      'updateMany',
      'start:early:inFlight=1',
      'end:early',
      'start:late:inFlight=1',
      'end:late',
      'user',
    ]);
  });
});
