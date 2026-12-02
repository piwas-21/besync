/**
 * Benefits data: unique ids, copy in both languages, numbers that match core-api, and that the
 * trust and safety rows are free in both columns. No prices live in this data.
 */
import { en, nl } from '../../../i18n/dictionary';
import { BENEFITS } from '../benefits';

const row = (id: string) => BENEFITS.find((b) => b.id === id)!;

describe('BENEFITS', () => {
  it('has unique row ids', () => {
    const ids = BENEFITS.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('has label and info copy in EN and NL for every row', () => {
    for (const b of BENEFITS) {
      for (const key of [b.labelKey, b.infoKey]) {
        expect(en).toHaveProperty([key]);
        expect(nl).toHaveProperty([key]);
      }
    }
  });

  it('matches the core-api limits (picks 10/25, Sync Signals 1/5)', () => {
    expect([row('daily-picks').freeValue, row('daily-picks').premiumValue]).toEqual([10, 25]);
    expect([row('sync-signals').freeValue, row('sync-signals').premiumValue]).toEqual([1, 5]);
  });

  it('describes who-liked-you as locked for free users today', () => {
    expect([row('likes-received').freeValue, row('likes-received').premiumValue]).toEqual([false, true]);
  });

  it('keeps the always-free rows free in both columns', () => {
    for (const id of ['verification', 'block-report', 'messaging', 'likes-with-notes', 'date-planning']) {
      expect([row(id).freeValue, row(id).premiumValue]).toEqual([true, true]);
    }
  });

  it('is immutable and carries no prices', () => {
    expect(Object.isFrozen(BENEFITS)).toBe(true);
    expect(BENEFITS.every((b) => Object.isFrozen(b))).toBe(true);
    expect(JSON.stringify(BENEFITS)).not.toMatch(/price|€|\$/i);
    for (const copy of [en, nl] as Record<string, unknown>[]) {
      for (const b of BENEFITS) {
        expect(String(copy[b.infoKey])).not.toMatch(/[€$£]/);
      }
    }
  });
});
