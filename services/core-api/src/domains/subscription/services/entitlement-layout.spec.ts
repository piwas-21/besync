import type { Subscription } from '../../../../prisma/generated/prisma/client';
import { SubscriptionStatus, SubscriptionTier } from '../../../../prisma/generated/prisma/enums';
import { DAY_MS } from '../subscription.utils';
import { relay } from './entitlement-layout';
import type { EntitlementTx, Pass } from './entitlement.types';
import { FakePrisma } from '../testing/fake-prisma';

const T0 = new Date('2026-01-01T00:00:00.000Z');

/** A fake database holding the given passes; its rows are what relay re-reads. */
function setup(specs: ReadonlyArray<{ id: string; createdAt: string; remMs: number }>) {
  const db = new FakePrisma();
  db.addUser('u1', { subscriptionTier: SubscriptionTier.FREE });
  const passes: Pass[] = specs.map(({ id, createdAt, remMs }) => ({
    row: db.addSubscription({
      id,
      userId: 'u1',
      tier: SubscriptionTier.MONTHLY,
      createdAt: new Date(createdAt),
      startDate: T0,
      endDate: T0,
      totalDays: 30,
      remainingDays: 30,
    }) as Subscription,
    remMs,
  }));
  const tx = db as unknown as EntitlementTx;
  return { db, tx, passes };
}

const row = (db: FakePrisma, id: string) => db.subscriptions.get(id)!;

/**
 * The pass ids the live-window statement was given, in order: the first unnest array. The bound
 * values follow the template: frozen flag, frozen-at, status, updated-at, then the ids.
 */
const unnestIds = (executeRaw: jest.SpyInstance): unknown =>
  (executeRaw.mock.calls[0] as unknown[])[5];

describe('relay', () => {
  it('lays live passes back to back from now and expires spent ones', async () => {
    const { db, tx, passes } = setup([
      { id: 'late', createdAt: '2025-12-03T00:00:00Z', remMs: 3 * DAY_MS },
      { id: 'spent', createdAt: '2025-12-02T00:00:00Z', remMs: 0 },
      { id: 'spent2', createdAt: '2025-12-02T12:00:00Z', remMs: -1 },
      { id: 'early', createdAt: '2025-12-01T00:00:00Z', remMs: 1.5 * DAY_MS },
    ]);
    const updateMany = jest.spyOn(db.subscription, 'updateMany');
    const executeRaw = jest.spyOn(db, '$executeRaw');

    await relay(tx, 'u1', passes, null, T0);

    expect(row(db, 'early')).toMatchObject({
      startDate: T0,
      endDate: new Date(T0.getTime() + 1.5 * DAY_MS),
      remainingDays: 2,
      isFrozen: false,
      frozenAt: null,
      status: SubscriptionStatus.ACTIVE,
    });
    expect(row(db, 'late')).toMatchObject({
      startDate: new Date(T0.getTime() + 1.5 * DAY_MS),
      endDate: new Date(T0.getTime() + 4.5 * DAY_MS),
      remainingDays: 3,
      isFrozen: false,
      frozenAt: null,
      status: SubscriptionStatus.ACTIVE,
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
    // ONE statement for both live passes, given in purchase order.
    expect(executeRaw).toHaveBeenCalledTimes(1);
    expect(unnestIds(executeRaw)).toEqual(['early', 'late']);
    expect(db.users.get('u1')).toMatchObject({
      subscriptionTier: SubscriptionTier.MONTHLY,
      subscriptionExpires: new Date(T0.getTime() + 4.5 * DAY_MS),
    });
  });

  it('skips the expiry statement when every pass is live', async () => {
    const { db, tx, passes } = setup([
      { id: 'a', createdAt: '2025-12-01T00:00:00Z', remMs: DAY_MS },
    ]);
    const updateMany = jest.spyOn(db.subscription, 'updateMany');

    await relay(tx, 'u1', passes, null, T0);

    expect(updateMany).not.toHaveBeenCalled();
  });

  it('freezes the windows from frozenAt and clears the expiry while paused', async () => {
    const { db, tx, passes } = setup([
      { id: 'p', createdAt: '2025-12-01T00:00:00Z', remMs: DAY_MS },
    ]);
    const frozenAt = new Date('2026-02-01T00:00:00Z');

    await relay(tx, 'u1', passes, frozenAt, T0);

    expect(row(db, 'p')).toMatchObject({
      startDate: frozenAt,
      endDate: new Date(frozenAt.getTime() + DAY_MS),
      remainingDays: 1,
      isFrozen: true,
      frozenAt,
      status: SubscriptionStatus.FROZEN,
    });
    expect(db.users.get('u1')).toMatchObject({
      subscriptionTier: SubscriptionTier.MONTHLY,
      subscriptionExpires: null,
    });
  });

  it('drops the user to FREE and writes no live statement when no pass has time left', async () => {
    const { db, tx, passes } = setup([{ id: 'gone', createdAt: '2025-12-01T00:00:00Z', remMs: 0 }]);
    const executeRaw = jest.spyOn(db, '$executeRaw');

    await relay(tx, 'u1', passes, null, T0);

    expect(executeRaw).not.toHaveBeenCalled();
    expect(row(db, 'gone').status).toBe(SubscriptionStatus.EXPIRED);
    expect(db.users.get('u1')).toMatchObject({
      subscriptionTier: SubscriptionTier.FREE,
      subscriptionExpires: null,
    });
  });

  it('fails and leaves the user row untouched when the live statement fails', async () => {
    const { db, tx, passes } = setup([
      { id: 'a', createdAt: '2025-12-01T00:00:00Z', remMs: DAY_MS },
      { id: 'b', createdAt: '2025-12-02T00:00:00Z', remMs: DAY_MS },
    ]);
    jest.spyOn(db, '$executeRaw').mockRejectedValueOnce(new Error('db down'));
    const userUpdate = jest.spyOn(db.user, 'update');

    await expect(relay(tx, 'u1', passes, null, T0)).rejects.toThrow('db down');
    expect(userUpdate).not.toHaveBeenCalled();
  });

  it('fails and leaves the user row untouched when the expiry statement fails', async () => {
    const { db, tx, passes } = setup([{ id: 'gone', createdAt: '2025-12-01T00:00:00Z', remMs: 0 }]);
    jest.spyOn(db.subscription, 'updateMany').mockRejectedValueOnce(new Error('db down'));
    const userUpdate = jest.spyOn(db.user, 'update');

    await expect(relay(tx, 'u1', passes, null, T0)).rejects.toThrow('db down');
    expect(userUpdate).not.toHaveBeenCalled();
  });
});
