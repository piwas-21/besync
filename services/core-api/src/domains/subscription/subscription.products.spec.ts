import { getPremiumProduct } from './subscription.products';
import { addDays, daysUntil, freezeAllowance, isPremiumNow } from './subscription.utils';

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

  it('freezeAllowance sums used pauses and defaults the cap to 5', () => {
    expect(freezeAllowance([])).toEqual({ used: 0, max: 5, left: 5 });
    expect(freezeAllowance([{ freezeCount: 2, maxFreezes: 5 }, { freezeCount: 4, maxFreezes: 5 }])).toEqual({
      used: 6, max: 5, left: 0,
    });
  });
});
