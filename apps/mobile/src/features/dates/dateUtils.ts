/**
 * Date planner calendar helpers. Days are Europe/Amsterdam calendar days (`YYYY-MM-DD`), the
 * zone the server plans in (core-api date-planner/amsterdam-time.ts), never the device zone:
 * a phone set to New York must still see the same 15 evenings the server accepts.
 * Pure functions, no Intl (Hermes time-zone support differs per platform).
 */

import type { DatePlan } from '../../api/datePlan';
import { t } from '../../i18n';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** Inclusive window the server accepts: today .. today + 14 (plannerWindow on the server). */
export const PLANNER_WINDOW_DAYS = 14;
/** The server takes 1 to 7 evenings. */
export const MAX_EVENINGS = 7;
/** Check-in offsets after the start (the server allows start .. start + 6h). */
export const CHECK_IN_HOURS = [1, 2, 3] as const;


const pad = (n: number): string => String(n).padStart(2, '0');

/** UTC instant of the last Sunday of a month, 00:00 UTC. */
function lastSundayUtc(year: number, month: number): number {
  const lastDay = Date.UTC(year, month + 1, 0);
  return lastDay - new Date(lastDay).getUTCDay() * DAY_MS;
}

/**
 * Amsterdam's UTC offset at an instant: CEST (+2h) from the last Sunday of March 01:00 UTC to
 * the last Sunday of October 01:00 UTC, CET (+1h) otherwise (EU rule).
 */
export function amsterdamOffsetMs(instant: number): number {
  const year = new Date(instant).getUTCFullYear();
  const start = lastSundayUtc(year, 2) + HOUR_MS;
  const end = lastSundayUtc(year, 9) + HOUR_MS;
  return instant >= start && instant < end ? 2 * HOUR_MS : HOUR_MS;
}

/** Today's Amsterdam calendar day. */
export function amsterdamToday(now: Date = new Date()): string {
  const local = new Date(now.getTime() + amsterdamOffsetMs(now.getTime()));
  return local.toISOString().slice(0, 10);
}

/** `YYYY-MM-DD` plus `days`. */
export function addDays(day: string, days: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Every evening a plan may use: today .. today + 14 (15 days). */
export function plannerDays(now: Date = new Date()): string[] {
  const today = amsterdamToday(now);
  return Array.from({ length: PLANNER_WINDOW_DAYS + 1 }, (_, i) => addDays(today, i));
}

/** "Fri 5 Dec" for `2026-12-05`. */
export function formatDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const weekday = t('dates.weekdays').split(',')[date.getUTCDay()];
  const month = t('dates.months').split(',')[date.getUTCMonth()];
  return `${weekday} ${date.getUTCDate()} ${month}`;
}

/** Start times on offer: 18:00 to 21:30 every 30 minutes. */
export const TIME_SLOTS: readonly string[] = Array.from({ length: 8 }, (_, i) => {
  const minutes = 18 * 60 + i * 30;
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
});

/** `HH:mm` plus whole hours, wrapping past midnight ("23:30" + 1 = "00:30"). */
export function addHoursToTime(time: string, hours: number): string {
  const [h, m] = time.split(':').map(Number);
  const minutes = (h * 60 + m + hours * 60) % (24 * 60);
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

export interface CheckInOption {
  hours: number;
  /** ISO instant with an offset (`Z`), what PUT check-in expects. */
  at: string;
  /** Amsterdam wall time of the check-in. */
  label: string;
}

export function checkInOptions(plan: Pick<DatePlan, 'startsAt' | 'time'>): CheckInOption[] {
  const start = Date.parse(plan.startsAt);
  return CHECK_IN_HOURS.map((hours) => ({
    hours,
    at: new Date(start + hours * HOUR_MS).toISOString(),
    label: addHoursToTime(plan.time, hours),
  }));
}

export const sameInstant = (a: string, b: string): boolean => Date.parse(a) === Date.parse(b);

/**
 * Orders `YYYY-MM-DD` days by UTF-16 code unit, which for this fixed-width format is calendar
 * order. Not localeCompare: the result feeds `>=` window checks and equality, so it must never
 * depend on the device locale.
 */
export function compareDays(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/** Adds or removes a day; adding beyond the maximum leaves the selection as it is. */
export function toggleDay(selected: readonly string[], day: string, max = MAX_EVENINGS): string[] {
  if (selected.includes(day)) return selected.filter((d) => d !== day);
  if (selected.length >= max) return [...selected];
  return [...selected, day].sort(compareDays);
}

/** Same days, any order. */
export const sameDays = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && [...a].sort(compareDays).join() === [...b].sort(compareDays).join();

/**
 * What "Share with a friend" sends: the day, time and place only. Nothing about the match
 * (no name, photo or profile) leaves the device through it.
 */
export function shareText(plan: Pick<DatePlan, 'date' | 'time' | 'place'>): string {
  return t('dates.share.text', { day: formatDay(plan.date), time: plan.time, place: plan.place });
}
