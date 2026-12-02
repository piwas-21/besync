/**
 * Where "Helpful" / "Not helpful" on the coaching card is remembered: on this device, under a key
 * that carries the account id, so a second account on the same phone starts clean (the app's
 * `storage` wrapper). Best effort: a storage failure reads as "no feedback" and a failed write is
 * ignored. Nothing here is sent anywhere.
 */
import { storage } from '../../../utils/storage';
import type { CoachFeedback, CoachVote } from './coachingModel';

export const coachFeedbackKey = (userId: string): string => `besync.editor.coachFeedback.${userId}`;

const isVote = (value: unknown): value is CoachVote => value === 'helpful' || value === 'not_helpful';

export async function loadCoachFeedback(userId: string): Promise<CoachFeedback> {
  try {
    const raw = await storage.getItem(coachFeedbackKey(userId));
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).filter(([, vote]) => isVote(vote))) as CoachFeedback;
  } catch {
    return {};
  }
}

/** Records one vote and returns the new map (the previous one is not changed). */
export async function saveCoachVote(
  userId: string,
  previous: CoachFeedback,
  stepId: string,
  vote: CoachVote,
): Promise<CoachFeedback> {
  const next: CoachFeedback = { ...previous, [stepId]: vote };
  try {
    await storage.setItem(coachFeedbackKey(userId), JSON.stringify(next));
  } catch {
    // Best effort: the vote still counts for this visit.
  }
  return next;
}
