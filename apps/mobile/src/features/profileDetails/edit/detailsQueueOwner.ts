/**
 * Who the queued onboarding details PATCHes may be sent for (T-150). A module of its own, with no
 * API import, so AuthContext can set it without pulling in the request layer.
 */
let currentUserId: string | null = null;

/** The signed-in user (null when signed out). Called by AuthContext on every session change. */
export function setDetailsQueueOwner(userId: string | null): void {
  currentUserId = userId;
}

export const isDetailsQueueOwner = (userId: string): boolean => currentUserId === userId;
