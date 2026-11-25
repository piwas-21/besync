import { getPremiumProduct } from './subscription.products';
import { DAY_MS, addDays, daysUntil, freezeAllowance, isPremiumNow, lateGrantRemainingMs, passRemainingMs } from './subscription.utils';

describe('premium products', () => {
  it('premium_1m = 30 days MONTHLY, premium_3m = 90 days QUARTERLY', () => {
    expect(getPremiumProduct('premium_1m')).toMatchObject({ days: 30, tier: 'MONTHLY' });
    expect(getPremiumProduct('premium_3m')).toMatchObject({ days: 90, tier: 'QUARTERLY' });
  });

  it('tolerates a Google Play base plan suffix and rejects unknown ids', () => {
    expect(getPremiumProduct('premium_1m:monthly')?.productId).toBe('premium_1m');
    expect(getPremiumProduct('premium_1y')).toBeNull();
    expect(getPremiumProduct('constructor')).toBeNull();
    expect(getPremiumProduct(null)).toBeNull();
  });
});

describe('subscription utils', () => {
  const now = new Date('2026-11-25T12:00:00Z');

  it('isPremiumNow needs a paid tier and a future expiry', () => {
    expect(isPremiumNow('MONTHLY', addDays(now, 1), now)).toBe(true);
    expect(isPremiumNow('MONTHLY', addDays(now, -1), now)).toBe(false);
    expect(isPremiumNow('MONTHLY', now, now)).toBe(false);
    expect(isPremiumNow('MONTHLY', null, now)).toBe(false);
    expect(isPremiumNow('FREE', addDays(now, 5), now)).toBe(false);
    expect(isPremiumNow(undefined, addDays(now, 5), now)).toBe(false);
  });

  it('daysUntil rounds up and never goes negative', () => {
    expect(daysUntil(addDays(now, 2.2), now)).toBe(3);
    expect(daysUntil(addDays(now, 10), now)).toBe(10);
    expect(daysUntil(addDays(now, -3), now)).toBe(0);
  });

  it('passRemainingMs measures each status from the right reference', () => {
    const win = (days: number) => ({ startDate: addDays(now, 5), endDate: addDays(now, 5 + days), totalDays: 30 });
    // ACTIVE: window not started yet -> all of it; started -> the part after now
    expect(passRemainingMs({ status: 'ACTIVE', ...win(30) }, now)).toBe(30 * DAY_MS);
    expect(passRemainingMs({ status: 'ACTIVE', ...win(30) }, addDays(now, 15))).toBe(20 * DAY_MS);
    expect(passRemainingMs({ status: 'ACTIVE', ...win(30) }, addDays(now, 100))).toBe(0);
    // FROZEN: measured from frozenAt, not from now
    expect(passRemainingMs({ status: 'FROZEN', frozenAt: addDays(now, 10), ...win(30) }, addDays(now, 99))).toBe(25 * DAY_MS);
    // EXPIRED: window length is the banked time; REFUNDED: nothing
    expect(passRemainingMs({ status: 'EXPIRED', ...win(12) }, now)).toBe(12 * DAY_MS);
    expect(passRemainingMs({ status: 'REFUNDED', ...win(12) }, now)).toBe(0);
    // never more than the pass length
    expect(passRemainingMs({ status: 'ACTIVE', startDate: now, endDate: addDays(now, 90), totalDays: 30 }, now)).toBe(30 * DAY_MS);
  });

  it('freezeAllowance takes the per-user used count and defaults the cap to 5', () => {
    expect(freezeAllowance(0, [])).toEqual({ used: 0, max: 5, left: 5 });
    expect(freezeAllowance(2, [{ maxFreezes: 5 }, { maxFreezes: 3 }])).toEqual({ used: 2, max: 5, left: 3 });
    expect(freezeAllowance(6, [{ maxFreezes: 5 }])).toEqual({ used: 6, max: 5, left: 0 });
  });

  describe('lateGrantRemainingMs', () => {
    const full = 30 * DAY_MS;
    const base = { fullMs: full, now, aheadRemainingMs: 0, consumedByLaterMs: 0 };

    it('a fresh purchase keeps all its days', () => {
      expect(lateGrantRemainingMs({ ...base, purchasedAt: now })).toBe(full);
    });

    it('only the unconsumed remainder of an older purchase is granted', () => {
      expect(lateGrantRemainingMs({ ...base, purchasedAt: addDays(now, -10) })).toBe(20 * DAY_MS);
      expect(lateGrantRemainingMs({ ...base, purchasedAt: addDays(now, -30) })).toBe(0);
      expect(lateGrantRemainingMs({ ...base, purchasedAt: addDays(now, -200) })).toBe(0);
    });

    it('is queued (full length) behind an earlier pass that is still running', () => {
      expect(lateGrantRemainingMs({ ...base, purchasedAt: addDays(now, -10), aheadRemainingMs: 5 * DAY_MS })).toBe(full);
    });

    it('time already covered by later-bought passes is not counted against it (bounded by the elapsed time)', () => {
      expect(lateGrantRemainingMs({ ...base, purchasedAt: addDays(now, -10), consumedByLaterMs: 4 * DAY_MS })).toBe(24 * DAY_MS);
      expect(lateGrantRemainingMs({ ...base, purchasedAt: addDays(now, -10), consumedByLaterMs: 99 * DAY_MS })).toBe(full);
    });
  });
});
