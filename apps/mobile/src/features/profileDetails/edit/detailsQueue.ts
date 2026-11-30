import { profileApi, type UpdateProfileData } from '../../../api/profile';

/**
 * Onboarding details PATCHes (T-150). They run one after another, so a slow earlier one never lands
 * after a newer one. Each is bound to the user it was created for: the request goes out with
 * whatever token is current when it runs, so it is dropped when the signed-in user is no longer
 * that user (logout, 401, account switch) and never writes one account's answers to another.
 */
let queue: Promise<void> = Promise.resolve();
let currentUserId: string | null = null;

/** The signed-in user (null when signed out). Called by AuthContext on every session change. */
export function setDetailsQueueOwner(userId: string | null): void {
  currentUserId = userId;
}

/** Queues a PATCH for `userId`. Not awaited by callers: a slow or failed request blocks nothing. */
export function enqueueDetailsPatch(userId: string, patch: UpdateProfileData): void {
  queue = queue.then(async () => {
    if (currentUserId !== userId) return;
    try {
      await profileApi.updateProfile(patch);
    } catch {
      // The details can be added later under "Your details".
    }
  });
}

/** Starts a fresh queue and signs out. Tests only (a test may leave a request that never answers). */
export function resetDetailsQueueForTests(): void {
  queue = Promise.resolve();
  currentUserId = null;
}
