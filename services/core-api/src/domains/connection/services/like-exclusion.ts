/**
 * Shared like-exclusion rule for the discovery feed and pass-undo (T-171).
 * A like hides a profile from the feed only for the day it was created (server-local
 * start of day); undo eligibility must use exactly the same window, or a profile liked
 * weeks ago can be shown, passed and then not undone.
 */

export function likeExclusionStart(now: Date = new Date()): Date {
  const start = new Date(now.getTime());
  start.setHours(0, 0, 0, 0);
  return start;
}

/** Prisma `where` for the viewer's likes that currently exclude profiles. */
export function activeLikeWhere(
  fromUserId: string,
  now: Date = new Date(),
  toUserId?: string
): { fromUserId: string; toUserId?: string; createdAt: { gte: Date } } {
  return {
    fromUserId,
    ...(toUserId !== undefined ? { toUserId } : {}),
    createdAt: { gte: likeExclusionStart(now) },
  };
}
