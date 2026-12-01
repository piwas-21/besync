import { getLocale, t } from '../../i18n';
import { deviceTimezone } from '../../services/timezoneSync';

/**
 * When the next set of people arrives (T-197): "today" is the calendar day in the person's own
 * IANA timezone (the one this device sends), so the allowance resets at that zone's next midnight.
 * This mirrors the server's day start rather than assuming 24 hours: a day can be 23 or 25 hours.
 */

const SEARCH_WINDOW_MS = 26 * 60 * 60 * 1000;
const PRECISION_MS = 1;

const keyFormatters = new Map<string, Intl.DateTimeFormat>();

/** The local calendar date of an instant in a zone, as one comparable number (YYYYMMDD). */
function dateKey(ms: number, timeZone: string): number {
  let formatter = keyFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric' });
    keyFormatters.set(timeZone, formatter);
  }
  const part = (type: string): number =>
    Number(formatter!.formatToParts(new Date(ms)).find((p) => p.type === type)?.value ?? 0);
  return part('year') * 10000 + part('month') * 100 + part('day');
}

/** The first instant after `now` that falls on a later calendar day in `timeZone` (UTC when null). */
export function nextDayStart(now: Date, timeZone: string | null): Date {
  const zone = timeZone ?? 'UTC';
  const today = dateKey(now.getTime(), zone);
  let low = now.getTime();
  let high = low + SEARCH_WINDOW_MS;
  while (high - low > PRECISION_MS) {
    const middle = Math.floor((low + high) / 2);
    if (dateKey(middle, zone) > today) high = middle;
    else low = middle;
  }
  return new Date(high);
}

const LOCALE_TAG = { en: 'en-US', nl: 'nl-NL' } as const;

/** True when `at` is exactly midnight on the clock of `zone` (the device zone when null). */
function isLocalMidnight(at: Date, zone: string | null): boolean {
  const parts = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23',
    ...(zone ? { timeZone: zone } : {}),
  }).formatToParts(at);
  const value = (type: string): number => Number(parts.find((p) => p.type === type)?.value ?? NaN);
  return value('hour') % 24 === 0 && value('minute') === 0;
}

/**
 * The line under "That's today's set": "New people at midnight" when the day resets at the clock's
 * midnight (the usual case, since the zone is the device's), else "New people at 9:00" with the
 * time. Null when the time cannot be worked out.
 */
export function resetCopy(
  now: Date,
  resetZone: string | null = deviceTimezone(),
  displayZone: string | null = deviceTimezone(),
): string | null {
  try {
    if (isLocalMidnight(nextDayStart(now, resetZone), displayZone)) return t('discover.today.resetMidnight');
  } catch {
    return null;
  }
  const time = formatResetTime(now, resetZone, displayZone);
  return time ? t('discover.today.resetAt', { time }) : null;
}

/**
 * "9:00" or "12:00 AM": the moment the next set arrives, shown in the zone the person is in now
 * (`displayZone`, the device's by default). `resetZone` is the zone whose midnight resets the day.
 */
export function formatResetTime(
  now: Date,
  resetZone: string | null = deviceTimezone(),
  displayZone: string | null = deviceTimezone(),
): string | null {
  try {
    const at = nextDayStart(now, resetZone);
    return new Intl.DateTimeFormat(LOCALE_TAG[getLocale()], {
      hour: 'numeric',
      minute: '2-digit',
      ...(displayZone ? { timeZone: displayZone } : {}),
    }).format(at);
  } catch {
    return null;
  }
}
