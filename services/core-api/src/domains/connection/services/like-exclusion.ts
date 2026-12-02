/**
 * Shared like-exclusion rule for the discovery feed, the daily like allowance and pass-undo
 * (T-171, T-197). A like hides a profile from the feed only for the day it was created, and
 * that same day is the one the daily allowance counts. "Day" starts at midnight in the user's
 * own timezone (`startOfUserDay`, UTC when unset), never the server's. Undo eligibility must
 * use exactly the same window, or a profile liked weeks ago can be shown, passed and then not
 * undone.
 */

/** Prisma `where` for the viewer's likes created since `dayStart` (the start of their day). */
export function activeLikeWhere(
  fromUserId: string,
  dayStart: Date,
  toUserId?: string
): { fromUserId: string; toUserId?: string; createdAt: { gte: Date } } {
  return {
    fromUserId,
    ...(toUserId !== undefined ? { toUserId } : {}),
    createdAt: { gte: dayStart },
  };
}
