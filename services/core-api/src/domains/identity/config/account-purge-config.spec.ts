import {
  DEFAULT_ACCOUNT_PURGE_AFTER_DAYS,
  purgeCutoff,
  purgeDueAt,
  resolvePurgeAfterDays,
} from './account-purge-config';

describe('resolvePurgeAfterDays', () => {
  it('defaults to 30 days when unset or blank', () => {
    expect(DEFAULT_ACCOUNT_PURGE_AFTER_DAYS).toBe(30);
    expect(resolvePurgeAfterDays(undefined)).toBe(30);
    expect(resolvePurgeAfterDays(null)).toBe(30);
    expect(resolvePurgeAfterDays('')).toBe(30);
    expect(resolvePurgeAfterDays('   ')).toBe(30);
  });

  it('accepts a whole number of days (string or number)', () => {
    expect(resolvePurgeAfterDays('7')).toBe(7);
    expect(resolvePurgeAfterDays(' 45 ')).toBe(45);
    expect(resolvePurgeAfterDays(90)).toBe(90);
    expect(resolvePurgeAfterDays('3650')).toBe(3650);
  });

  it.each(['0', '-5', '1.5', '7d', 'abc', '3651', '1e3', '0x10'])(
    'rejects %p (a typo must fail at boot, never purge early)',
    (value) => {
      expect(() => resolvePurgeAfterDays(value)).toThrow(/ACCOUNT_PURGE_AFTER_DAYS/);
    },
  );
});

describe('purge dates', () => {
  it('purgeCutoff is `days` before now; purgeDueAt is `days` after the deletion', () => {
    const now = new Date('2026-12-31T00:00:00.000Z');
    expect(purgeCutoff(now, 30).toISOString()).toBe('2026-12-01T00:00:00.000Z');
    expect(purgeDueAt(new Date('2026-12-01T00:00:00.000Z'), 30).toISOString()).toBe(
      '2026-12-31T00:00:00.000Z',
    );
  });
});
