/**
 * Opening context of a match (T-070).
 *
 * When a like carried a public note, that note is the first thing the pair talks about.
 * Chat has no system/context message, so it is exposed on the match and conversation
 * payloads and mobile renders it. Only the public `note` is ever read here; the private
 * note never leaves the sender's own likes endpoint.
 */

export interface OpeningContext {
  /** The user who wrote the note. */
  fromUserId: string;
  note: string;
  target: { type: string; id: string | null } | null;
}

export interface LikeContextRow {
  fromUserId: string;
  note: string | null;
  targetType: string | null;
  targetId: string | null;
  createdAt: Date;
}

/** The earliest like of the pair that has a note, or null when none has one. */
export function pickOpeningContext(likes: readonly LikeContextRow[]): OpeningContext | null {
  const withNote = likes
    .filter((l) => typeof l.note === 'string' && l.note.length > 0)
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const first = withNote[0];
  if (!first || !first.note) return null;
  return {
    fromUserId: first.fromUserId,
    note: first.note,
    target: first.targetType ? { type: first.targetType, id: first.targetId } : null,
  };
}
