import { canonicalTimeZone, startOfUserDay } from './user-day';

const iso = (d: Date): string => d.toISOString();

describe('startOfUserDay', () => {
  it('is UTC midnight when no timezone is stored', () => {
    const now = new Date('2026-06-10T15:30:45.123Z');
    expect(iso(startOfUserDay(now, null))).toBe('2026-06-10T00:00:00.000Z');
    expect(iso(startOfUserDay(now, undefined))).toBe('2026-06-10T00:00:00.000Z');
  });

  it('falls back to UTC for a zone that is not valid', () => {
    const now = new Date('2026-06-10T15:30:00Z');
    expect(iso(startOfUserDay(now, 'Not/AZone'))).toBe('2026-06-10T00:00:00.000Z');
  });

  it('does not mutate its input', () => {
    const now = new Date('2026-06-10T15:30:00Z');
    startOfUserDay(now, 'Europe/Amsterdam');
    expect(iso(now)).toBe('2026-06-10T15:30:00.000Z');
  });

  describe('Europe/Amsterdam', () => {
    const tz = 'Europe/Amsterdam';

    it('uses local midnight in winter (UTC+1): 00:30 local belongs to the new day', () => {
      expect(iso(startOfUserDay(new Date('2026-01-15T23:30:00Z'), tz))).toBe(
        '2026-01-15T23:00:00.000Z'
      );
    });

    it('uses local midnight in summer (UTC+2): 23:30 UTC is already tomorrow', () => {
      expect(iso(startOfUserDay(new Date('2026-07-01T22:30:00Z'), tz))).toBe(
        '2026-07-01T22:00:00.000Z'
      );
    });

    it('is exact just before and just after local midnight', () => {
      expect(iso(startOfUserDay(new Date('2026-01-15T22:59:59.999Z'), tz))).toBe(
        '2026-01-14T23:00:00.000Z'
      );
      expect(iso(startOfUserDay(new Date('2026-01-15T23:00:00.000Z'), tz))).toBe(
        '2026-01-15T23:00:00.000Z'
      );
    });

    it('handles the spring-forward day (23 h): midnight is still CET (UTC+1)', () => {
      // 2026-03-29: clocks go 02:00 -> 03:00 at 01:00 UTC
      expect(iso(startOfUserDay(new Date('2026-03-29T12:00:00Z'), tz))).toBe(
        '2026-03-28T23:00:00.000Z'
      );
      // the day after starts at CEST midnight (UTC+2)
      expect(iso(startOfUserDay(new Date('2026-03-30T10:00:00Z'), tz))).toBe(
        '2026-03-29T22:00:00.000Z'
      );
    });

    it('handles the fall-back day (25 h): midnight is still CEST (UTC+2)', () => {
      // 2026-10-25: clocks go 03:00 -> 02:00 at 01:00 UTC
      expect(iso(startOfUserDay(new Date('2026-10-25T00:30:00Z'), tz))).toBe(
        '2026-10-24T22:00:00.000Z'
      );
      expect(iso(startOfUserDay(new Date('2026-10-25T22:30:00Z'), tz))).toBe(
        '2026-10-24T22:00:00.000Z'
      );
      // 23:30 UTC is 00:30 CET on the 26th: a new day (CET midnight = 23:00 UTC)
      expect(iso(startOfUserDay(new Date('2026-10-25T23:30:00Z'), tz))).toBe(
        '2026-10-25T23:00:00.000Z'
      );
      expect(iso(startOfUserDay(new Date('2026-10-26T12:00:00Z'), tz))).toBe(
        '2026-10-25T23:00:00.000Z'
      );
    });
  });

  describe('Pacific/Auckland (east of UTC)', () => {
    const tz = 'Pacific/Auckland';

    it('winter (UTC+12): 13:00 UTC is already the next local day', () => {
      expect(iso(startOfUserDay(new Date('2026-06-10T13:00:00Z'), tz))).toBe(
        '2026-06-10T12:00:00.000Z'
      );
    });

    it('around the September spring-forward (to UTC+13)', () => {
      // 2026-09-27: 02:00 -> 03:00 NZST->NZDT at 14:00 UTC on the 26th
      expect(iso(startOfUserDay(new Date('2026-09-27T05:00:00Z'), tz))).toBe(
        '2026-09-26T12:00:00.000Z'
      );
      expect(iso(startOfUserDay(new Date('2026-09-28T01:00:00Z'), tz))).toBe(
        '2026-09-27T11:00:00.000Z'
      );
    });

    it('the local date is ahead of the UTC date', () => {
      const now = new Date('2026-06-10T20:00:00Z'); // 08:00 on the 11th in Auckland
      expect(startOfUserDay(now, tz).getTime()).toBeGreaterThan(
        startOfUserDay(now, null).getTime()
      );
    });
  });

  it('a zone west of UTC (America/Los_Angeles) starts the day behind UTC', () => {
    // 03:00 UTC on the 10th is 20:00 on the 9th in Los Angeles (UTC-7)
    expect(iso(startOfUserDay(new Date('2026-06-10T03:00:00Z'), 'America/Los_Angeles'))).toBe(
      '2026-06-09T07:00:00.000Z'
    );
  });

  it('a day whose local midnight does not exist starts at the first instant of the date', () => {
    // Asia/Beirut: 2026-03-29 00:00 -> 01:00; the date begins at 01:00 EEST = 22:00 UTC
    expect(iso(startOfUserDay(new Date('2026-03-29T12:00:00Z'), 'Asia/Beirut'))).toBe(
      '2026-03-28T22:00:00.000Z'
    );
  });
});

describe('canonicalTimeZone', () => {
  it('accepts real IANA zones and returns the canonical name', () => {
    expect(canonicalTimeZone('Europe/Amsterdam')).toBe('Europe/Amsterdam');
    expect(canonicalTimeZone('europe/amsterdam')).toBe('Europe/Amsterdam');
    expect(canonicalTimeZone('Pacific/Auckland')).toBe('Pacific/Auckland');
    expect(canonicalTimeZone('America/Argentina/Buenos_Aires')).toBeTruthy();
    expect(canonicalTimeZone('UTC')).toBe('UTC');
  });

  it.each([
    ['unknown zone', 'Mars/Olympus'],
    ['empty', ''],
    ['blank', '   '],
    ['padded', ' Europe/Amsterdam '],
    ['UTC offset', '+01:00'],
    ['offset word', 'UTC+1'],
    ['oversized', 'A'.repeat(5000)],
    ['over 64 chars', `Europe/${'a'.repeat(60)}`],
    ['control characters', 'Europe/Amsterdam\n'],
    ['sql-ish', "Europe/Amsterdam'; DROP TABLE users;--"],
    ['path traversal', '../../etc/passwd'],
    ['too many segments', 'a/b/c/d'],
    ['number', 5],
    ['null', null],
    ['object', { toString: () => 'UTC' }],
  ])('rejects %s', (_label, value) => {
    expect(canonicalTimeZone(value)).toBeNull();
  });
});
