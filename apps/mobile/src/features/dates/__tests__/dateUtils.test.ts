import {
  addDays,
  addHoursToTime,
  amsterdamOffsetMs,
  amsterdamToday,
  checkInOptions,
  compareDays,
  formatDay,
  MAX_EVENINGS,
  plannerDays,
  sameDays,
  shareText,
  TIME_SLOTS,
  toggleDay,
} from '../dateUtils';

describe('Amsterdam calendar days', () => {
  it('uses CET in winter and CEST in summer', () => {
    expect(amsterdamOffsetMs(Date.parse('2026-01-15T12:00:00Z'))).toBe(3600000);
    expect(amsterdamOffsetMs(Date.parse('2026-07-15T12:00:00Z'))).toBe(7200000);
  });

  it('switches exactly at 01:00 UTC on the last Sundays of March and October', () => {
    expect(amsterdamOffsetMs(Date.parse('2026-03-29T00:59:59Z'))).toBe(3600000);
    expect(amsterdamOffsetMs(Date.parse('2026-03-29T01:00:00Z'))).toBe(7200000);
    expect(amsterdamOffsetMs(Date.parse('2026-10-25T00:59:59Z'))).toBe(7200000);
    expect(amsterdamOffsetMs(Date.parse('2026-10-25T01:00:00Z'))).toBe(3600000);
  });

  it('is already tomorrow in Amsterdam late at night UTC (not the device zone)', () => {
    expect(amsterdamToday(new Date('2026-12-04T23:30:00Z'))).toBe('2026-12-05');
    expect(amsterdamToday(new Date('2026-12-31T23:30:00Z'))).toBe('2027-01-01');
    expect(amsterdamToday(new Date('2026-07-04T22:30:00Z'))).toBe('2026-07-05');
    expect(amsterdamToday(new Date('2026-07-04T21:30:00Z'))).toBe('2026-07-04');
  });

  it('offers today .. today + 14 (15 evenings), like the server window', () => {
    const days = plannerDays(new Date('2026-12-28T10:00:00Z'));
    expect(days).toHaveLength(15);
    expect(days[0]).toBe('2026-12-28');
    expect(days[14]).toBe('2027-01-11');
  });

  it('adds days across months and formats them', () => {
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(formatDay('2026-12-05')).toBe('Sat 5 Dec');
  });
});

describe('times and check-in', () => {
  it('offers 18:00 to 21:30 every 30 minutes', () => {
    expect(TIME_SLOTS).toEqual(['18:00', '18:30', '19:00', '19:30', '20:00', '20:30', '21:00', '21:30']);
  });

  it('wraps wall times past midnight', () => {
    expect(addHoursToTime('21:30', 3)).toBe('00:30');
  });

  it('builds check-in times as ISO instants with an offset, 1 to 3 hours after the start', () => {
    const options = checkInOptions({ startsAt: '2026-12-05T18:30:00.000Z', time: '19:30' });
    expect(options.map((o) => o.label)).toEqual(['20:30', '21:30', '22:30']);
    expect(options[0].at).toBe('2026-12-05T19:30:00.000Z');
    options.forEach((o) => expect(o.at).toMatch(/(Z|[+-]\d{2}:\d{2})$/));
  });
});

describe('evening selection', () => {
  it('toggles without mutating and caps at 7', () => {
    const start = ['2026-12-02'];
    const added = toggleDay(start, '2026-12-01');
    expect(added).toEqual(['2026-12-01', '2026-12-02']);
    expect(start).toEqual(['2026-12-02']);
    expect(toggleDay(added, '2026-12-02')).toEqual(['2026-12-01']);
    const full = Array.from({ length: MAX_EVENINGS }, (_, i) => addDays('2026-12-01', i));
    expect(toggleDay(full, '2026-12-20')).toEqual(full);
  });

  it('keeps a toggled-in day in calendar order, across month and year ends', () => {
    expect(toggleDay(['2026-12-31', '2027-01-02'], '2027-01-01')).toEqual(['2026-12-31', '2027-01-01', '2027-01-02']);
    expect(toggleDay(['2026-12-09', '2026-12-11'], '2026-12-10')).toEqual(['2026-12-09', '2026-12-10', '2026-12-11']);
  });

  it('orders days by code unit, never by locale', () => {
    expect(['2026-12-10', '2026-12-09', '2027-01-01', '2026-11-30'].sort(compareDays)).toEqual([
      '2026-11-30',
      '2026-12-09',
      '2026-12-10',
      '2027-01-01',
    ]);
    // A locale-aware compare would put 'é' before 'f'; code-unit order puts it after 'z'.
    expect(['é', 'f', 'B', 'a'].sort(compareDays)).toEqual(['B', 'a', 'f', 'é']);
    expect(compareDays('2026-12-01', '2026-12-01')).toBe(0);
  });

  it('compares day sets in any order', () => {
    expect(sameDays(['2026-12-10', '2026-12-09'], ['2026-12-09', '2026-12-10'])).toBe(true);
    expect(sameDays(['a', 'b'], ['b', 'a'])).toBe(true);
    expect(sameDays(['a'], ['a', 'b'])).toBe(false);
  });
});

describe('shareText', () => {
  it('holds only the day, time and place', () => {
    expect(shareText({ date: '2026-12-05', time: '19:30', place: 'Cafe Luxembourg' })).toBe(
      'I have a date on Sat 5 Dec at 19:30, at Cafe Luxembourg. I will let you know when I am home.'
    );
  });
});
