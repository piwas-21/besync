/**
 * Where "Not now" is remembered on this device (the app's `storage` wrapper), one map per account
 * so the next account on the device never inherits it. Best effort: a storage failure reads as
 * "not dismissed" and a failed write is ignored.
 */
import { storage } from '../../utils/storage';
import type { CompletenessKey } from '../../api/profile';
import type { Dismissals } from './model';

/** The old device-wide key: its owner is unknown, so it is only ever deleted. */
export const LEGACY_DISMISSALS_KEY = 'besync.completeness.nudgeDismissed';

export const dismissalsKey = (userId: string): string =>
  `${LEGACY_DISMISSALS_KEY}.${userId.replace(/[^A-Za-z0-9._-]/g, '_')}`;

export async function loadDismissals(userId: string): Promise<Dismissals> {
  try {
    const raw = await storage.getItem(dismissalsKey(userId));
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Dismissals;
  } catch {
    return {};
  }
}

/** Records the dismissal and returns the new map (the previous one is not mutated). */
export async function saveDismissal(
  userId: string,
  previous: Dismissals,
  key: CompletenessKey,
  now: number,
): Promise<Dismissals> {
  const next: Dismissals = { ...previous, [key]: now };
  try {
    await storage.setItem(dismissalsKey(userId), JSON.stringify(next));
  } catch {
    // Best effort: the card is hidden for the current story only; the next card reads storage again.
  }
  return next;
}

export async function clearDismissals(userId: string): Promise<void> {
  try {
    await storage.deleteItem(dismissalsKey(userId));
  } catch {
    // Best effort.
  }
}

export async function clearLegacyDismissals(): Promise<void> {
  try {
    await storage.deleteItem(LEGACY_DISMISSALS_KEY);
  } catch {
    // Best effort.
  }
}
