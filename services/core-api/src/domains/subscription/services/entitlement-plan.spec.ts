import { SubscriptionStatus, SubscriptionTier } from '../../../../prisma/generated/prisma/enums';
import { getPremiumProduct } from '../subscription.products';
import { DAY_MS } from '../subscription.utils';
import { subscriptionRow, T0 } from '../testing/subscription-row';
import {
  decideGrant,
  layoutOf,
  newPassData,
  planAppend,
  planAttach,
  planDetach,
  planRelay,
} from './entitlement-plan';
import type { GrantFacts } from './entitlement-plan';
import type { Pass } from './entitlement.types';

const day = (n: number) => new Date(T0.getTime() + n * DAY_MS);
const pass = (id: string, remDays: number, overrides = {}): Pass => ({
  row: subscriptionRow(id, 'u1', overrides),
  remMs: remDays * DAY_MS,
});

describe('planRelay', () => {
  it('lays passes back to back from now in purchase order and expires spent ones', () => {
    const plan = planRelay('u1', [pass('p3', 3), pass('p2', 0), pass('p1', 1.5)], null, T0);

    expect(plan.live.map((r) => r.id)).toEqual(['p1', 'p3']);
    expect(plan.live[0]).toMatchObject({
      startDate: T0,
      endDate: day(1.5),
      remainingDays: 2,
      status: SubscriptionStatus.ACTIVE,
      isFrozen: false,
      frozenAt: null,
    });
    expect(plan.live[1]).toMatchObject({ startDate: day(1.5), endDate: day(4.5) });
    expect(plan.expired.map((r) => r.id)).toEqual(['p2']);
    expect(plan.expired[0]).toMatchObject({ status: SubscriptionStatus.EXPIRED, remainingDays: 0 });
    expect(plan.user).toEqual({
      subscriptionTier: SubscriptionTier.MONTHLY,
      subscriptionExpires: day(4.5),
    });
  });

  it('a paused layout starts at frozenAt, freezes the passes and clears the expiry', () => {
    const frozenAt = day(10);
    const plan = planRelay('u1', [pass('p1', 2)], frozenAt, T0);

    expect(plan.live[0]).toMatchObject({
      startDate: frozenAt,
      endDate: day(12),
      status: SubscriptionStatus.FROZEN,
      isFrozen: true,
      frozenAt,
    });
    expect(plan.user.subscriptionExpires).toBeNull();
  });

  it('with no time left anywhere the user drops to FREE and every pass has the same expired data', () => {
    const plan = planRelay('u1', [pass('a', 0), pass('b', -1)], null, T0);

    expect(plan.live).toEqual([]);
    expect(plan.expired.map((r) => r.id)).toEqual(['a', 'b']);
    expect(plan.expiredData).toEqual({
      status: SubscriptionStatus.EXPIRED,
      isFrozen: false,
      frozenAt: null,
      startDate: T0,
      endDate: T0,
      remainingDays: 0,
    });
    expect(plan.user).toEqual({
      subscriptionTier: SubscriptionTier.FREE,
      subscriptionExpires: null,
    });
  });

  it('the tier of the user is the tier of the LAST live pass', () => {
    const plan = planRelay(
      'u1',
      [pass('p1', 1), pass('p2', 1, { tier: SubscriptionTier.QUARTERLY })],
      null,
      T0
    );
    expect(plan.user.subscriptionTier).toBe(SubscriptionTier.QUARTERLY);
  });

  it('does not mutate its input and breaks creation-time ties by id', () => {
    const tie = new Date('2025-12-01T00:00:00Z');
    const passes = [pass('b', 1, { createdAt: tie }), pass('a', 2, { createdAt: tie })];
    const snapshot = JSON.stringify(passes);

    const plan = planRelay('u1', passes, null, T0);

    expect(plan.live.map((r) => r.id)).toEqual(['a', 'b']);
    expect(JSON.stringify(passes)).toBe(snapshot);
  });
});

describe('layoutOf', () => {
  it('keeps only live rows in purchase order with the time each has left', () => {
    const layout = layoutOf(
      [
        subscriptionRow('p2', 'u1', { startDate: T0 }, 5),
        subscriptionRow('p1', 'u1', { status: SubscriptionStatus.EXPIRED }),
        subscriptionRow('p3', 'u1', { status: SubscriptionStatus.REFUNDED }),
        subscriptionRow('p0', 'u1', { startDate: T0 }, 2),
      ],
      T0
    );

    expect(layout.passes.map((p) => [p.row.id, p.remMs])).toEqual([
      ['p0', 2 * DAY_MS],
      ['p2', 5 * DAY_MS],
    ]);
    expect(layout.frozenAt).toBeNull();
  });

  it('a frozen pass makes the layout frozen at its frozenAt (or now when it has none)', () => {
    const frozen = subscriptionRow('p1', 'u1', {
      status: SubscriptionStatus.FROZEN,
      isFrozen: true,
      frozenAt: day(3),
    });
    expect(layoutOf([frozen], T0).frozenAt).toEqual(day(3));
    expect(layoutOf([{ ...frozen, frozenAt: null }], T0).frozenAt).toEqual(T0);
  });
});

describe('planDetach', () => {
  const layout = layoutOf(
    [subscriptionRow('p1', 'u1', {}, 10), subscriptionRow('p2', 'u1', { startDate: day(10) }, 20)],
    day(4)
  );
  const [p1] = layout.passes;

  it('EXPIRED banks the time left and re-lays the rest of the sender', () => {
    const plan = planDetach(layout, p1!.row, SubscriptionStatus.EXPIRED, day(4));

    expect(plan.remMs).toBe(6 * DAY_MS);
    expect(plan.rowData).toEqual({
      status: SubscriptionStatus.EXPIRED,
      isFrozen: false,
      frozenAt: null,
      startDate: day(4),
      endDate: day(10),
      remainingDays: 6,
    });
    expect(plan.relay?.live.map((r) => r.id)).toEqual(['p2']);
    expect(plan.relay?.live[0]).toMatchObject({ startDate: day(4), endDate: day(24) });
  });

  it('REFUNDED loses the time: a zero-length window', () => {
    const plan = planDetach(layout, p1!.row, SubscriptionStatus.REFUNDED, day(4));

    expect(plan.remMs).toBe(6 * DAY_MS);
    expect(plan.rowData).toMatchObject({ endDate: day(4), remainingDays: 0 });
  });

  it('a pass that is not in the layout is measured on its own row and nothing is re-laid', () => {
    const expired = subscriptionRow('x1', 'u1', { status: SubscriptionStatus.EXPIRED }, 7);
    const plan = planDetach(layout, expired, SubscriptionStatus.EXPIRED, day(4));

    expect(plan.relay).toBeNull();
    expect(plan.remMs).toBe(7 * DAY_MS); // the banked time
  });

  it('measures a paused sender from its frozenAt, not from now', () => {
    const frozenAt = day(2);
    const frozen = layoutOf(
      [
        subscriptionRow(
          'f1',
          'u1',
          { status: SubscriptionStatus.FROZEN, isFrozen: true, frozenAt },
          8
        ),
      ],
      day(50)
    );
    const plan = planDetach(frozen, frozen.passes[0]!.row, SubscriptionStatus.EXPIRED, day(50));

    expect(plan.remMs).toBe(8 * DAY_MS - 2 * DAY_MS);
    expect(plan.relay?.user.subscriptionTier).toBe(SubscriptionTier.FREE);
  });
});

describe('planAttach', () => {
  const revoked = subscriptionRow('r1', 'u1', { status: SubscriptionStatus.EXPIRED }, 12);

  it('puts the pass at the end of an active receiver layout', () => {
    const receiver = layoutOf([subscriptionRow('a1', 'u2', {}, 5)], T0);

    const plan = planAttach(receiver, revoked, 'u2', 12 * DAY_MS, T0);

    expect(plan.rowData).toEqual({ userId: 'u2', status: SubscriptionStatus.ACTIVE });
    expect(plan.moved).toMatchObject({ id: 'r1', userId: 'u2', status: SubscriptionStatus.ACTIVE });
    expect(plan.relay?.live.map((r) => [r.id, r.endDate])).toEqual([
      ['a1', day(5)],
      ['r1', day(17)],
    ]);
  });

  it('a pass moved to a paused receiver is FROZEN with the receivers frozenAt', () => {
    const receiver = layoutOf(
      [
        subscriptionRow(
          'a1',
          'u2',
          { status: SubscriptionStatus.FROZEN, isFrozen: true, frozenAt: day(3) },
          5
        ),
      ],
      day(9)
    );

    const plan = planAttach(receiver, revoked, 'u2', 12 * DAY_MS, day(9));

    expect(plan.rowData.status).toBe(SubscriptionStatus.FROZEN);
    expect(plan.relay?.user.subscriptionExpires).toBeNull();
    expect(plan.relay?.live[1]).toMatchObject({ isFrozen: true, frozenAt: day(3) });
  });

  it('with no time left only the owner changes and nothing is re-laid', () => {
    const plan = planAttach({ frozenAt: null, passes: [] }, revoked, 'u2', 0, day(1));

    expect(plan.relay).toBeNull();
    expect(plan.rowData).toEqual({
      userId: 'u2',
      status: SubscriptionStatus.EXPIRED,
      isFrozen: false,
      frozenAt: null,
      startDate: day(1),
      endDate: day(1),
    });
    expect(plan.moved.userId).toBe('u2');
  });

  it('does not mutate the row it is given', () => {
    const before = JSON.stringify(revoked);
    planAttach({ frozenAt: null, passes: [] }, revoked, 'u2', DAY_MS, T0);
    expect(JSON.stringify(revoked)).toBe(before);
  });
});

describe('planAppend and newPassData', () => {
  it('builds the ledger columns of a purchase, storing only a 3-letter currency upper-cased', () => {
    const product = getPremiumProduct('premium_3m')!;
    const base = {
      transactionId: 't',
      productId: 'premium_3m',
      store: 'APP_STORE' as const,
      environment: 'PRODUCTION' as const,
    };

    expect(newPassData('u1', product, { ...base, currency: 'usd', amount: 4.5 }, T0)).toMatchObject(
      {
        userId: 'u1',
        tier: SubscriptionTier.QUARTERLY,
        totalDays: 90,
        currency: 'USD',
        amount: 4.5,
      }
    );
    const noCurrency = newPassData('u1', product, { ...base, currency: 'EURO' }, T0);
    expect(noCurrency).not.toHaveProperty('currency');
    expect(noCurrency.amount).toBeNull();
  });

  it('lays the new pass after the live ones with its full length', () => {
    const product = getPremiumProduct('premium_1m')!;
    const layout = layoutOf([subscriptionRow('a1', 'u1', {}, 5)], T0);
    const fresh = subscriptionRow('n1', 'u1', { startDate: T0, endDate: T0 });

    const plan = planAppend(layout, fresh, product, T0);

    expect(plan.live.map((r) => [r.id, r.startDate, r.endDate])).toEqual([
      ['a1', T0, day(5)],
      ['n1', day(5), day(35)],
    ]);
  });
});

describe('decideGrant', () => {
  const facts: GrantFacts = {
    product: getPremiumProduct('premium_1m'),
    hasRow: false,
    userExists: true,
    pendingRefund: false,
    grantedMarker: false,
  };

  it.each<[string, Partial<GrantFacts>, string]>([
    ['all clear', {}, 'granted'],
    ['unknown product', { product: null }, 'unknown_product'],
    ['a ledger row exists (also a zero-day REFUNDED row)', { hasRow: true }, 'duplicate'],
    ['the user does not exist', { userExists: false }, 'unknown_user'],
    ['a refund arrived first', { pendingRefund: true }, 'refunded'],
    ['granted before (marker outlives the rows)', { grantedMarker: true }, 'duplicate'],
  ])('%s -> %s', (_label, change, outcome) => {
    expect(decideGrant({ ...facts, ...change })).toBe(outcome);
  });

  it('keeps the order of the rules: product, row, user, refund, marker', () => {
    const all = { hasRow: true, userExists: false, pendingRefund: true, grantedMarker: true };
    expect(decideGrant({ ...facts, ...all, product: null })).toBe('unknown_product');
    expect(decideGrant({ ...facts, ...all })).toBe('duplicate');
    expect(decideGrant({ ...facts, ...all, hasRow: false })).toBe('unknown_user');
    expect(decideGrant({ ...facts, ...all, hasRow: false, userExists: true })).toBe('refunded');
  });
});
