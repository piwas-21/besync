/**
 * Where "Not now" is remembered on this device (the app's `storage` wrapper). Best effort: a
 * storage failure reads as "not dismissed" and a failed write is ignored.
 */
import { storage } from '../../utils/storage';
import type { CompletenessKey } from '../../api/profile';
import type { Dismissals } from './model';

export const DISMISSALS_KEY = 'besync.completeness.nudgeDismissed';

export async function loadDismissals(): Promise<Dismissals> {
  try {
    const raw = await storage.getItem(DISMISSALS_KEY);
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
  previous: Dismissals,
  key: CompletenessKey,
  now: number,
): Promise<Dismissals> {
  const next: Dismissals = { ...previous, [key]: now };
  try {
    await storage.setItem(DISMISSALS_KEY, JSON.stringify(next));
  } catch {
    // Best effort: the card is hidden for the current story only; the next card reads storage again.
  }
  return next;
}
