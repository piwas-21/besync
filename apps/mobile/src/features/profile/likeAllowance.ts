import { useSyncExternalStore } from 'react';

/** How many of today's likes a person has left, as the Discover feed last said. */
export interface LikeAllowance {
  userId: string;
  remaining: number;
  limit: number;
}

let current: LikeAllowance | null = null;
const listeners = new Set<() => void>();

/** Discover tells the Profile tab what is left; this app has no endpoint that reads it on its own. */
export function publishLikeAllowance(next: LikeAllowance | null): void {
  if (
    current === next ||
    (current && next && current.userId === next.userId && current.remaining === next.remaining && current.limit === next.limit)
  ) {
    return;
  }
  current = next;
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** The last allowance Discover published for this person; null before the first feed (or another account's). */
export function useLikeAllowance(userId: string | undefined): LikeAllowance | null {
  const value = useSyncExternalStore(subscribe, () => current, () => current);
  return value && userId && value.userId === userId ? value : null;
}
