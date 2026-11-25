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

  describe('lateGrantRemainingMs (replay of the back-to-back purchase timeline)', () => {
    const full = 30 * DAY_MS;
    const pass = (days: number, bought: number) => ({ purchasedAt: addDays(now, bought), fullMs: days * DAY_MS });
    const grant = (bought: number, others: ReturnType<typeof pass>[] = [], at = now) =>
      lateGrantRemainingMs({ purchasedAt: addDays(now, bought), fullMs: full, now: at, others });

    it('a fresh purchase keeps all its days', () => {
      expect(grant(0)).toBe(full);
    });

    it('the only pass: only the unconsumed remainder of an older purchase is granted', () => {
      expect(grant(-10)).toBe(20 * DAY_MS);
      expect(grant(-30)).toBe(0);
      expect(grant(-200)).toBe(0);
    });

    it('queued behind an earlier pass that is still running: full length', () => {
      expect(grant(-3, [pass(30, -5)])).toBe(full);
    });

    it('queued behind an earlier pass that is already USED UP: starts when that one ended', () => {
      // A bought -35 ran -35..-5; N bought -30 starts at -5 -> 25 days left
      expect(grant(-30, [pass(30, -35)])).toBe(25 * DAY_MS);
    });

    it('bought before a running pass: goes first and the running one is not shortened', () => {
      // A bought -5 (25 left). N bought -10: N -10..20, A 20..50 -> total 50 = 25 + 25
      expect(grant(-10, [pass(30, -5)])).toBe(25 * DAY_MS);
    });

    it('bought before a later pass that has ALREADY RUN OUT: that pass is pushed back and gets time again', () => {
      // N bought -50, B bought -45 (ran out at -15 without N). Replay: N -50..-20, B -20..10 -> 10 left
      expect(grant(-50, [pass(30, -45)])).toBe(10 * DAY_MS);
      // a later pass that really is over even in the replay changes nothing
      expect(grant(-90, [pass(30, -45)])).toBe(0);
    });

    it('ignores nothing it should not: three passes stacked in the past', () => {
      // A -100..-70, B -70..-40, C bought -60 waits until -40: -40..-10 -> over
      expect(grant(-60, [pass(30, -100), pass(30, -70)])).toBe(0);
      // D bought -20 right after: starts at -10 -> -10..20 -> 20 left
      expect(grant(-20, [pass(30, -100), pass(30, -70), pass(30, -60)])).toBe(20 * DAY_MS);
    });

    it('the grant never exceeds the pass length and never goes negative', () => {
      expect(grant(5)).toBe(full); // future purchase time (callers clamp, the maths stays sane)
      expect(grant(-500, [pass(30, -400)])).toBe(0);
    });

    it('property: restoring on day k+1 instead of day k never changes the grant by more than a day', () => {
      let a = 12345;
      const rand = () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
      for (let trial = 0; trial < 300; trial += 1) {
        const others = Array.from({ length: Math.floor(rand() * 5) }, () =>
          pass(rand() < 0.5 ? 30 : 90, -Math.floor(rand() * 260)),
        );
        const bought = -Math.floor(rand() * 260);
        let previous = grant(bought, others, addDays(now, -150));
        for (let day = -149; day <= 150; day += 1) {
          const current = grant(bought, others, addDays(now, day));
          // purchased-at is a fixed moment: moving "today" must not jump (tolerance: 1 day + rounding)
          expect(Math.abs(current - previous)).toBeLessThanOrEqual(DAY_MS + 1);
          expect(current).toBeGreaterThanOrEqual(0);
          expect(current).toBeLessThanOrEqual(full);
          previous = current;
        }
      }
    });
  });
});
