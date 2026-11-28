import {
  addDays,
  amsterdamInstant,
  amsterdamToday,
  formatDay,
  parseDay,
  plannerWindow,
} from './amsterdam-time';

describe('amsterdamToday', () => {
  it('is the Amsterdam calendar day, not the UTC one (winter, UTC+1)', () => {
    expect(amsterdamToday(new Date('2026-12-05T22:59:00Z'))).toBe('2026-12-05');
    expect(amsterdamToday(new Date('2026-12-05T23:00:00Z'))).toBe('2026-12-06');
  });

  it('follows summer time (UTC+2)', () => {
    expect(amsterdamToday(new Date('2026-07-01T21:59:00Z'))).toBe('2026-07-01');
    expect(amsterdamToday(new Date('2026-07-01T22:00:00Z'))).toBe('2026-07-02');
  });

  it('rolls over the year', () => {
    expect(amsterdamToday(new Date('2026-12-31T23:30:00Z'))).toBe('2027-01-01');
  });
});

describe('plannerWindow', () => {
  it('runs from today to today + 14 days, inclusive', () => {
    expect(plannerWindow(new Date('2026-12-05T10:00:00Z'))).toEqual({
      from: '2026-12-05',
      to: '2026-12-19',
    });
  });

  it('uses the Amsterdam day just after local midnight', () => {
    expect(plannerWindow(new Date('2026-12-05T23:30:00Z'))).toEqual({
      from: '2026-12-06',
      to: '2026-12-20',
    });
  });

  it('crosses a month end and a leap day', () => {
    expect(plannerWindow(new Date('2028-02-20T12:00:00Z')).to).toBe('2028-03-05');
  });
});

describe('parseDay / formatDay / addDays', () => {
  it('rejects shapes and days that do not exist', () => {
    expect(parseDay('2026-02-30')).toBeNull();
    expect(parseDay('2026-13-01')).toBeNull();
    expect(parseDay('26-1-1')).toBeNull();
    expect(parseDay('2026-12-05T10:00')).toBeNull();
  });

  it('round-trips', () => {
    expect(formatDay(parseDay('2026-12-05')!)).toBe('2026-12-05');
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2026-12-05', -30)).toBe('2026-11-05');
  });
});

describe('amsterdamInstant', () => {
  it('converts winter wall time (UTC+1)', () => {
    expect(amsterdamInstant('2026-12-05', '19:30')!.toISOString()).toBe('2026-12-05T18:30:00.000Z');
  });

  it('converts summer wall time (UTC+2)', () => {
    expect(amsterdamInstant('2026-07-04', '19:30')!.toISOString()).toBe('2026-07-04T17:30:00.000Z');
  });

  it('handles the evening before and after the clocks go forward (2027-03-28)', () => {
    expect(amsterdamInstant('2027-03-27', '23:00')!.toISOString()).toBe('2027-03-27T22:00:00.000Z');
    expect(amsterdamInstant('2027-03-28', '12:00')!.toISOString()).toBe('2027-03-28T10:00:00.000Z');
  });

  it('handles the evening before and after the clocks go back (2026-10-25)', () => {
    expect(amsterdamInstant('2026-10-24', '23:00')!.toISOString()).toBe('2026-10-24T21:00:00.000Z');
    expect(amsterdamInstant('2026-10-25', '12:00')!.toISOString()).toBe('2026-10-25T11:00:00.000Z');
  });

  it('takes the first occurrence of a repeated wall time (clocks go back 2026-10-25)', () => {
    // 02:30 happens twice: 00:30Z (CEST) and 01:30Z (CET); the first one wins
    expect(amsterdamInstant('2026-10-25', '02:30')!.toISOString()).toBe('2026-10-25T00:30:00.000Z');
  });

  it('moves a skipped wall time forward by the gap (clocks go forward 2027-03-28)', () => {
    // 02:30 does not exist; 03:30 CEST = 01:30Z
    expect(amsterdamInstant('2027-03-28', '02:30')!.toISOString()).toBe('2027-03-28T01:30:00.000Z');
  });

  it('returns null for an invalid day or time', () => {
    expect(amsterdamInstant('2026-02-30', '19:30')).toBeNull();
    expect(amsterdamInstant('2026-12-05', '24:00')).toBeNull();
    expect(amsterdamInstant('2026-12-05', '7:30')).toBeNull();
  });
});
