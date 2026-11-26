/**
 * Tiny in-memory bus for "this user was blocked or reported" so screens that
 * show the same user (Discover deck, open chat thread) can react without a refetch.
 */

type Listener = (userId: string) => void;

const blockedIds = new Set<string>();
const listeners = new Set<Listener>();

/** Record a successful block/report and notify subscribers. */
export const emitUserBlocked = (userId: string): void => {
  blockedIds.add(userId);
  [...listeners].forEach((listener) => listener(userId));
};

/** Forget a block (after an unblock). */
export const markUserUnblocked = (userId: string): void => {
  blockedIds.delete(userId);
};

export const isUserBlocked = (userId: string | null | undefined): boolean =>
  !!userId && blockedIds.has(userId);

/** Returns an unsubscribe function. */
export const subscribeUserBlocked = (listener: Listener): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/**
 * Forget every recorded block. Called whenever the signed-in user changes
 * (login, logout, 401) so one account's blocks never leak to the next.
 * Subscribers stay registered; they only react to future events.
 */
export const clearBlockedUsers = (): void => {
  blockedIds.clear();
};

/** Test helper. */
export const resetSafetyEvents = (): void => {
  blockedIds.clear();
  listeners.clear();
};
