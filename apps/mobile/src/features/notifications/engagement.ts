/**
 * "The person just did something that makes a notification worth having": their first like or a match.
 * The API layer reports it after a like or a like-back went through; the notification ask (see
 * NotificationAskHost) listens. Nothing here knows about permissions or screens, so the Discover and
 * Likes screens stay untouched.
 */

export type Engagement = 'like' | 'match';
type Listener = (kind: Engagement) => void;

const listeners = new Set<Listener>();

/** A like or a match went through on the server. */
export function reportEngagement(kind: Engagement): void {
  for (const listener of [...listeners]) listener(kind);
}

/** Listens until the returned function is called. */
export function subscribeEngagement(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
