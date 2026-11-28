/**
 * Europe/Amsterdam calendar math for the date planner (T-071), with Intl only.
 *
 * A "day" is an Amsterdam calendar day: availability, the 14 day window and the daily cleanup all
 * count in it, so a user at 00:30 local time never sees yesterday's date as "today". Dates travel
 * as `YYYY-MM-DD` strings; the database keeps them in DATE columns (UTC midnight of that day).
 *
 * @module Communication/DatePlanner
 */

export const PLANNER_TIME_ZONE = 'Europe/Amsterdam';
const DAY_MS = 24 * 60 * 60 * 1000;

const DATE_SHAPE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_SHAPE = /^([01]\d|2[0-3]):([0-5]\d)$/;

const partsFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: PLANNER_TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

/** Wall-clock parts of an instant in Amsterdam. */
function amsterdamParts(instant: Date): Record<string, number> {
  const parts: Record<string, number> = {};
  for (const part of partsFormat.formatToParts(instant)) {
    if (part.type !== 'literal') parts[part.type] = Number(part.value);
  }
  return parts;
}

/** Milliseconds Amsterdam is ahead of UTC at the given instant (3600000 or 7200000). */
function offsetMs(instant: Date): number {
  const p = amsterdamParts(instant);
  const asUtc = Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!);
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/** The Amsterdam calendar day of an instant, as `YYYY-MM-DD`. */
export function amsterdamToday(now: Date = new Date()): string {
  const p = amsterdamParts(now);
  return `${String(p.year).padStart(4, '0')}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

/** `YYYY-MM-DD` parsed into a UTC-midnight Date, or null when it is not a real calendar day. */
export function parseDay(day: string): Date | null {
  const match = DATE_SHAPE.exec(day);
  if (!match) return null;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(y, m - 1, d));
  const real =
    date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
  return real ? date : null;
}

/** UTC-midnight Date back to `YYYY-MM-DD`. */
export function formatDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** The day `days` after (or before, when negative) the given day. */
export function addDays(day: string, days: number): string {
  const date = parseDay(day);
  if (!date) throw new RangeError('Invalid day');
  return formatDay(new Date(date.getTime() + days * DAY_MS));
}

/** Inclusive window availability and plans may use: today .. today + `PLANNER_WINDOW_DAYS`. */
export const PLANNER_WINDOW_DAYS = 14;

export function plannerWindow(now: Date = new Date()): { from: string; to: string } {
  const from = amsterdamToday(now);
  return { from, to: addDays(from, PLANNER_WINDOW_DAYS) };
}

/**
 * The instant at which `HH:mm` on the given Amsterdam day happens. A wall time that does not exist
 * (the hour skipped when the clocks go forward) is moved forward by the DST gap; an ambiguous one
 * (the hour repeated when they go back) resolves to the first occurrence.
 */
export function amsterdamInstant(day: string, time: string): Date | null {
  const date = parseDay(day);
  const match = TIME_SHAPE.exec(time);
  if (!date || !match) return null;
  const wallAsUtc = date.getTime() + (Number(match[1]) * 60 + Number(match[2])) * 60 * 1000;
  // The two offsets in force around that day (CET and CEST differ by one hour only on a change day)
  const offsets = [offsetMs(new Date(wallAsUtc - DAY_MS)), offsetMs(new Date(wallAsUtc + DAY_MS))];
  // An offset is right when the instant it gives really has that offset; with two valid ones the
  // wall time is repeated (clocks go back) and the earlier instant, the first occurrence, wins.
  const valid = offsets
    .map((offset) => wallAsUtc - offset)
    .filter((instant, i) => offsetMs(new Date(instant)) === offsets[i])
    .sort((a, b) => a - b);
  // None valid: the wall time was skipped (clocks go forward); use the offset from before the gap
  const candidate = new Date(valid[0] ?? wallAsUtc - offsets[0]!);
  return Number.isNaN(candidate.getTime()) ? null : candidate;
}
