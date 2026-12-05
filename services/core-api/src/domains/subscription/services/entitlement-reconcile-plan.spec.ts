import type { Subscription } from '../../../../prisma/generated/prisma/client';
import { SubscriptionStatus, SubscriptionTier } from '../../../../prisma/generated/prisma/enums';
import { DAY_MS } from '../subscription.utils';
import { subscriptionRow, T0 } from '../testing/subscription-row';
import { decideReconcile, foldReconcile } from './entitlement-reconcile-plan';
import type { ReconcileInput } from './entitlement-reconcile-plan';
import { PurchaseOwnerChangedError } from './entitlement.types';
import type { RevenueCatPurchase } from './revenuecat.client';

const day = (n: number) => new Date(T0.getTime() + n * DAY_MS);
const FROZEN = { status: SubscriptionStatus.FROZEN, isFrozen: true };

const buy = (transactionId: string, onDay = 0, productId = 'premium_1m'): RevenueCatPurchase => ({
  transactionId,
  productId,
  store: 'APP_STORE',
  environment: 'PRODUCTION',
  purchasedAt: day(onDay),
});

/** Receiver u2 (exists, locked together with u1), now = T0, three ids to hand out. */
function input(change: Partial<ReconcileInput> = {}): ReconcileInput {
  return {
    userId: 'u2',
    purchases: [],
    now: T0,
    rows: [],
    targetExists: true,
    refundedTransactions: new Set(),
    grantedTransactions: new Set(),
    held: new Set(['u1', 'u2']),
    newIds: ['n1', 'n2', 'n3'],
    createdAtStart: T0.getTime(),
    ...change,
  };
}

const owned = (id: string, userId: string, change: Partial<Subscription> = {}, remDays = 30) =>
  subscriptionRow(id, userId, { storeTransactionId: `tx-${id}`, ...change }, remDays);

const byId = (rows: readonly Subscription[], id: string) => rows.find((r) => r.id === id)!;

describe('decideReconcile', () => {
  const held = new Set(['u1', 'u2']);
  const revoked = (userId: string, remDays: number) =>
    owned('r', userId, { status: SubscriptionStatus.EXPIRED }, remDays);

  it.each<[string, Subscription | null, string]>([
    ['no ledger row yet', null, 'grant'],
    ['a refunded row', owned('p', 'u1', { status: SubscriptionStatus.REFUNDED }), 'none'],
    ['a live pass the receiver already owns', owned('p', 'u2'), 'none'],
    ['a pass of another user', owned('p', 'u1'), 'move'],
    ['a revoked pass of another user (carries its banked time)', revoked('u1', 5), 'move'],
    ['a revoked pass the receiver lost, time left', revoked('u2', 5), 'reclaim'],
    ['an expired pass of the receiver with no time left', revoked('u2', 0), 'none'],
  ])('%s -> %s', (_label, row, action) => {
    expect(decideReconcile(row, 'u2', held, T0)).toBe(action);
  });

  it('throws the retryable error for a move or reclaim whose owner is not locked', () => {
    expect(() => decideReconcile(owned('p', 'u9'), 'u2', held, T0)).toThrow(
      PurchaseOwnerChangedError
    );
    expect(() => decideReconcile(revoked('u2', 5), 'u2', new Set(['u1']), T0)).toThrow(
      PurchaseOwnerChangedError
    );
  });

  it('never throws for a pass that needs nothing, whoever is locked', () => {
    expect(decideReconcile(owned('p', 'u2'), 'u2', new Set(), T0)).toBe('none');
    expect(
      decideReconcile(
        owned('p', 'u9', { status: SubscriptionStatus.REFUNDED }),
        'u2',
        new Set(),
        T0
      )
    ).toBe('none');
  });
});

describe('foldReconcile: grants', () => {
  it('stacks restored passes in purchase order with ids and creation times in that order', () => {
    const plan = foldReconcile(
      input({ purchases: [buy('b', 2, 'premium_3m'), buy('a', 1)], createdAtStart: 5000 })
    );

    expect(plan.granted).toBe(2);
    expect(plan.newRows.map((r) => [r.id, r.storeTransactionId, r.createdAt.getTime()])).toEqual([
      ['n1', 'a', 5000],
      ['n2', 'b', 5001],
    ]);
    expect(byId(plan.newRows, 'n1')).toMatchObject({ startDate: T0, endDate: day(30) });
    expect(byId(plan.newRows, 'n2')).toMatchObject({ startDate: day(30), endDate: day(120) });
    expect(plan.users).toEqual([
      { userId: 'u2', subscriptionTier: SubscriptionTier.QUARTERLY, subscriptionExpires: day(120) },
    ]);
    expect(plan.markers).toEqual([
      { transactionId: 'a', userId: 'u2' },
      { transactionId: 'b', userId: 'u2' },
    ]);
    expect(plan.changedRows).toEqual([]);
  });

  it('keeps the input order for purchases bought at the same time', () => {
    const plan = foldReconcile(input({ purchases: [buy('z', 1), buy('a', 1), buy('m', 1)] }));
    expect(plan.newRows.map((r) => r.storeTransactionId)).toEqual(['z', 'a', 'm']);
  });

  it('applies a transaction id that appears twice once: one row, one marker, one grant', () => {
    const plan = foldReconcile(input({ purchases: [buy('a', 1), buy('a', 2)] }));

    expect(plan.granted).toBe(1);
    expect(plan.newRows).toHaveLength(1);
    expect(plan.markers).toHaveLength(1);
    expect(plan.moved).toBe(0);
  });

  it('does not grant an unknown product (and writes nothing for it)', () => {
    const plan = foldReconcile(input({ purchases: [buy('a', 1, 'gold_forever')] }));

    expect(plan).toMatchObject({ granted: 0, moved: 0, newRows: [], markers: [], users: [] });
  });

  it('does not grant a transaction with a refund marker or a granted marker', () => {
    const plan = foldReconcile(
      input({
        purchases: [buy('refunded'), buy('granted-before'), buy('fresh', 3)],
        refundedTransactions: new Set(['refunded']),
        grantedTransactions: new Set(['granted-before']),
      })
    );

    expect(plan.newRows.map((r) => r.storeTransactionId)).toEqual(['fresh']);
    expect(plan.markers).toEqual([{ transactionId: 'fresh', userId: 'u2' }]);
  });

  it('does not grant to a user that does not exist', () => {
    const plan = foldReconcile(input({ purchases: [buy('a')], targetExists: false }));
    expect(plan).toMatchObject({ granted: 0, newRows: [], users: [] });
  });

  it('a paused receiver stays paused: the new pass joins the saved time, no expiry', () => {
    const frozenAt = day(-3);
    const rows = [owned('a1', 'u2', { ...FROZEN, frozenAt, startDate: frozenAt }, 10)];

    const plan = foldReconcile(input({ rows, purchases: [buy('new')] }));

    expect(byId(plan.newRows, 'n1')).toMatchObject({
      status: SubscriptionStatus.FROZEN,
      isFrozen: true,
      frozenAt,
      startDate: day(7),
      endDate: day(37),
    });
    expect(plan.users[0]).toMatchObject({ userId: 'u2', subscriptionExpires: null });
  });

  it('expires a live pass of the receiver that has no time left when the layout is re-laid', () => {
    const rows = [owned('old', 'u2', { startDate: day(-40) }, 30)]; // ended 10 days ago

    const plan = foldReconcile(input({ rows, purchases: [buy('new')] }));

    expect(byId(plan.changedRows, 'old')).toMatchObject({
      status: SubscriptionStatus.EXPIRED,
      remainingDays: 0,
      startDate: T0,
      endDate: T0,
    });
    expect(byId(plan.newRows, 'n1')).toMatchObject({ startDate: T0, endDate: day(30) });
  });

  it('fails clearly when it is not given enough ids', () => {
    expect(() =>
      foldReconcile(input({ purchases: [buy('a'), buy('b', 1)], newIds: ['only'] }))
    ).toThrow('ran out of ids');
  });
});

describe('foldReconcile: moves and reclaims', () => {
  const senderRows = [owned('p1', 'u1', {}, 10), owned('p2', 'u1', { startDate: day(10) }, 20)];

  it('moves a pass with the time it has left and re-lays both users', () => {
    const plan = foldReconcile(input({ rows: senderRows, purchases: [buy('tx-p1')], now: day(4) }));

    expect(plan.moved).toBe(1);
    expect(plan.granted).toBe(0);
    expect(byId(plan.changedRows, 'p1')).toMatchObject({
      userId: 'u2',
      status: SubscriptionStatus.ACTIVE,
      startDate: day(4),
      endDate: day(10),
    });
    expect(byId(plan.changedRows, 'p2')).toMatchObject({ userId: 'u1', startDate: day(4) });
    expect(plan.users.map((u) => [u.userId, u.subscriptionExpires])).toEqual([
      ['u1', day(24)],
      ['u2', day(10)],
    ]);
  });

  it('moves several passes of one sender and re-lays the sender from the net result', () => {
    const plan = foldReconcile(
      input({ rows: senderRows, purchases: [buy('tx-p1', 1), buy('tx-p2', 2)] })
    );

    expect(plan.moved).toBe(2);
    expect(plan.users.map((u) => [u.userId, u.subscriptionTier, u.subscriptionExpires])).toEqual([
      ['u1', SubscriptionTier.FREE, null],
      ['u2', SubscriptionTier.MONTHLY, day(30)],
    ]);
  });

  it('a missing target user still counts as moved: the pass stays revoked with its time banked', () => {
    const plan = foldReconcile(
      input({ rows: senderRows, purchases: [buy('tx-p1')], targetExists: false, now: day(4) })
    );

    expect(plan.moved).toBe(1);
    expect(plan.warnings).toEqual(['Transfer target u2 not found; pass p1 stays revoked']);
    expect(byId(plan.changedRows, 'p1')).toMatchObject({
      userId: 'u1',
      status: SubscriptionStatus.EXPIRED,
      remainingDays: 6,
    });
    expect(plan.users.map((u) => u.userId)).toEqual(['u1']);
  });

  it('measures a PAUSED sender from its saved time and leaves it FREE without expiry', () => {
    const frozenAt = day(2);
    const rows = [owned('f1', 'u1', { ...FROZEN, frozenAt, startDate: frozenAt }, 8)];

    const plan = foldReconcile(input({ rows, purchases: [buy('tx-f1')], now: day(50) }));

    expect(byId(plan.changedRows, 'f1')).toMatchObject({
      userId: 'u2',
      startDate: day(50),
      endDate: day(58),
    });
    expect(plan.users.find((u) => u.userId === 'u1')).toMatchObject({
      subscriptionTier: SubscriptionTier.FREE,
      subscriptionExpires: null,
    });
  });

  it('a pass moved to a PAUSED receiver is frozen with the receivers saved time', () => {
    const frozenAt = day(-5);
    const rows = [
      owned('f1', 'u2', { ...FROZEN, frozenAt, startDate: frozenAt }, 4),
      owned('p1', 'u1', {}, 10),
    ];

    const plan = foldReconcile(input({ rows, purchases: [buy('tx-p1')] }));

    expect(byId(plan.changedRows, 'p1')).toMatchObject({
      userId: 'u2',
      status: SubscriptionStatus.FROZEN,
      frozenAt,
      startDate: day(-1),
      endDate: day(9),
    });
    expect(plan.users.find((u) => u.userId === 'u2')?.subscriptionExpires).toBeNull();
  });

  it('a pass with no time left only changes owner: neither user is touched', () => {
    const spent = owned('s1', 'u1', { status: SubscriptionStatus.EXPIRED }, 0);

    const plan = foldReconcile(input({ rows: [spent], purchases: [buy('tx-s1')] }));

    expect(plan.moved).toBe(1);
    expect(plan.users).toEqual([]);
    expect(plan.changedRows).toEqual([expect.objectContaining({ id: 's1', userId: 'u2' })]);
  });

  it('gives a revoked pass back to the same user with the time it banked', () => {
    const revoked = owned('r1', 'u2', { status: SubscriptionStatus.EXPIRED }, 12);

    const plan = foldReconcile(input({ rows: [revoked], purchases: [buy('tx-r1')] }));

    expect(plan.moved).toBe(1);
    expect(byId(plan.changedRows, 'r1')).toMatchObject({
      status: SubscriptionStatus.ACTIVE,
      startDate: T0,
      endDate: day(12),
    });
    expect(plan.users).toEqual([
      { userId: 'u2', subscriptionTier: SubscriptionTier.MONTHLY, subscriptionExpires: day(12) },
    ]);
  });

  it('leaves refunded rows and passes the receiver already holds alone', () => {
    const rows = [
      owned('x1', 'u1', { status: SubscriptionStatus.REFUNDED }, 0),
      owned('m1', 'u2', {}, 5),
    ];

    const plan = foldReconcile(input({ rows, purchases: [buy('tx-x1'), buy('tx-m1')] }));

    expect(plan).toMatchObject({ granted: 0, moved: 0, changedRows: [], users: [], newRows: [] });
  });

  it('a duplicated transaction id with an existing target moves it once', () => {
    const plan = foldReconcile(
      input({ rows: senderRows, purchases: [buy('tx-p1', 1), buy('tx-p1', 2)] })
    );
    expect(plan.moved).toBe(1);
  });

  it('a duplicated id with a missing target counts twice, like the one-at-a-time walk', () => {
    const plan = foldReconcile(
      input({
        rows: senderRows,
        purchases: [buy('tx-p1', 1), buy('tx-p1', 2)],
        targetExists: false,
      })
    );
    expect(plan.moved).toBe(2);
  });

  it('fails with the retryable error, before writing anything, when an owner is not locked', () => {
    const rows = [owned('p1', 'u1'), owned('q1', 'u9')];

    expect(() =>
      foldReconcile(input({ rows, purchases: [buy('tx-p1', 1), buy('tx-q1', 2)] }))
    ).toThrow(PurchaseOwnerChangedError);
  });

  it('a move and a grant in one call: the grant is laid after the moved pass', () => {
    const plan = foldReconcile(
      input({ rows: senderRows, purchases: [buy('tx-p1', 1), buy('fresh', 2)] })
    );

    expect(plan.granted).toBe(1);
    expect(plan.moved).toBe(1);
    expect(byId(plan.newRows, 'n1')).toMatchObject({ startDate: day(10), endDate: day(40) });
  });
});

describe('foldReconcile: purity', () => {
  it('does not mutate its input and returns the same plan twice', () => {
    const rows = [owned('p1', 'u1', {}, 10), owned('a1', 'u2', {}, 3)];
    const given = input({ rows, purchases: [buy('tx-p1', 1), buy('new', 2)] });
    const before = JSON.stringify(given);

    const first = foldReconcile(given);
    const second = foldReconcile(given);

    expect(JSON.stringify(given)).toBe(before);
    expect(second).toEqual(first);
  });
});
