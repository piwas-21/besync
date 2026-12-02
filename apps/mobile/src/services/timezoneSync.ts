/**
 * Tells the server which timezone this device is in (T-197), so "today" (the daily like
 * allowance) starts at the person's own midnight. Best effort: it never throws and never blocks
 * sign-in; the server keeps the last zone it accepted (a change is accepted once per 24 h) and
 * counts in UTC until it has one.
 */

import { getCalendars } from 'expo-localization';
import { timezoneApi } from '../api/timezone';

/** The device's IANA timezone (e.g. "Europe/Amsterdam"), or null when it cannot be read. */
export function deviceTimezone(): string | null {
  try {
    const fromCalendar = getCalendars()[0]?.timeZone;
    if (fromCalendar) return fromCalendar;
  } catch {
    // fall through to Intl
  }
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}

/** Sends the device timezone once; any failure (offline, 400, 5xx) is ignored. */
export async function syncDeviceTimezone(): Promise<void> {
  const timezone = deviceTimezone();
  if (!timezone) return;
  try {
    await timezoneApi.set(timezone);
  } catch {
    // The next sign-in or app start tries again.
  }
}
