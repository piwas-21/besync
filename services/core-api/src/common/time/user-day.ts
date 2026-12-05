/**
 * "Today" for a user (T-197): the start of the current calendar day in the user's own IANA
 * timezone (`User.timezone`), UTC when none is stored. Never the server's local zone, so the
 * daily like allowance, the like exclusion window and the Sync Signal count all reset at the
 * user's midnight and are identical on every server.
 *
 * DST-safe: the day start is found by searching for the first instant whose local calendar
 * date equals today's, so a 23 h or 25 h day (or a missing local midnight) is handled.
 */

const MAX_TIMEZONE_LENGTH = 64;
// An IANA name: letters first (rejects UTC offsets such as "+01:00" that Intl also accepts),
// then letters, digits, "_", "+", "-", up to three "/" separated parts.
const IANA_SHAPE = /^[A-Za-z][A-Za-z0-9_+-]*(\/[A-Za-z0-9_+-]+){0,2}$/;
const SEARCH_WINDOW_MS = 48 * 60 * 60 * 1000;

const formatters = new Map<string, Intl.DateTimeFormat>();

function dateFormatter(timeZone: string): Intl.DateTimeFormat {
  const cached = formatters.get(timeZone);
  if (cached) return cached;
  const created = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  });
  formatters.set(timeZone, created);
  return created;
}

/**
 * The canonical IANA name for a client-supplied zone, or null when it is not a real zone.
 * Bounded length and shape first, so an oversized or odd string never reaches `Intl`.
 */
export function canonicalTimeZone(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const value = raw;
  if (value.length === 0 || value.length > MAX_TIMEZONE_LENGTH || !IANA_SHAPE.test(value)) {
    return null;
  }
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: value }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
}

/** The local calendar date of an instant in a zone, as one comparable number (YYYYMMDD). */
function localDateKey(ms: number, timeZone: string): number {
  let year = 0;
  let month = 0;
  let day = 0;
  for (const part of dateFormatter(timeZone).formatToParts(new Date(ms))) {
    if (part.type === 'year') year = Number(part.value);
    else if (part.type === 'month') month = Number(part.value);
    else if (part.type === 'day') day = Number(part.value);
  }
  return year * 10000 + month * 100 + day;
}

/**
 * The first instant of `now`'s calendar day in `timezone` (UTC when null, empty or not a
 * valid zone). Does not mutate its input.
 */
export function startOfUserDay(now: Date, timezone: string | null | undefined): Date {
  const zone = timezone ? canonicalTimeZone(timezone) : null;
  if (!zone) {
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  }
  const nowMs = now.getTime();
  const today = localDateKey(nowMs, zone);
  // First instant in (nowMs - 48 h, nowMs] whose local date is today. A day is never longer
  // than 48 h, and the local date only moves forward, so a binary search is exact.
  let low = nowMs - SEARCH_WINDOW_MS; // local date < today
  let high = nowMs; // local date == today
  while (high - low > 1) {
    const mid = low + Math.floor((high - low) / 2);
    if (localDateKey(mid, zone) >= today) high = mid;
    else low = mid;
  }
  return new Date(high);
}
