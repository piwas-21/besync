/**
 * Opening context of a match (T-070, T-218).
 *
 * When a like carried a public note or pointed at one photo or prompt, that is the first thing
 * the pair talks about: the chat shows it as a pinned card at the top of the thread. Chat has no
 * system/context message, so it is exposed on the match and conversation payloads and mobile
 * renders it. Only the public `note` is ever read here; the private note never leaves the
 * sender's own likes endpoint.
 */

/** The liked thing itself, so the card can show it. Only what its owner published. */
export type OpeningItem =
  | { type: 'photo'; url: string }
  | { type: 'prompt'; question: string; answer: string }
  | { type: 'voice'; question: string };

export interface OpeningContext {
  /** The user who sent the like. */
  fromUserId: string;
  /** The public note; an empty string when the like only pointed at an item. */
  note: string;
  target: { type: string; id: string | null } | null;
  /** The liked photo or prompt, when it still exists and belongs to the liked person. */
  item?: OpeningItem;
  /** T-225: 'signal' when the context comes from an accepted Sync Signal. Absent for likes. */
  source?: 'like' | 'signal';
}

export interface LikeContextRow {
  fromUserId: string;
  note: string | null;
  targetType: string | null;
  targetId: string | null;
  createdAt: Date;
}

/** The two reads the item lookup needs; PrismaService satisfies it. */
export interface OpeningItemSource {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  photo: { findMany(args: any): Promise<any[]> };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  profilePrompt: { findMany(args: any): Promise<any[]> };
}

/**
 * The context of a pair: the earliest like with a note, else the earliest like that pointed at
 * an item, or null when no like has either.
 */
export function pickOpeningContext(likes: readonly LikeContextRow[]): OpeningContext | null {
  const byTime = [...likes].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const withNote = byTime.find((l) => typeof l.note === 'string' && l.note.length > 0);
  const first = withNote ?? byTime.find((l) => !!l.targetType);
  if (!first) return null;
  return {
    fromUserId: first.fromUserId,
    note: first.note ?? '',
    target: first.targetType ? { type: first.targetType, id: first.targetId } : null,
  };
}

/**
 * Adds the liked photo or prompt to each context. The item must belong to `ownerUserId` (the
 * person who was liked), so a forged targetId can never show somebody else's content. One read
 * per kind, whatever the number of conversations. A context without a resolvable item comes
 * back unchanged.
 */
export async function attachOpeningItems(
  source: OpeningItemSource,
  entries: ReadonlyArray<{ context: OpeningContext | null; ownerUserId: string }>
): Promise<Array<OpeningContext | null>> {
  const idsOf = (...types: string[]): string[] => [
    ...new Set(
      entries.flatMap(({ context }) =>
        context?.target && types.includes(context.target.type) && context.target.id
          ? [context.target.id]
          : []
      )
    ),
  ];
  const photoIds = idsOf('photo');
  const promptIds = idsOf('prompt', 'voice');
  const [photos, prompts] = await Promise.all([
    photoIds.length
      ? source.photo.findMany({
          where: { id: { in: photoIds } },
          select: { id: true, url: true, profile: { select: { userId: true } } },
        })
      : Promise.resolve([]),
    promptIds.length
      ? source.profilePrompt.findMany({
          where: { id: { in: promptIds } },
          select: {
            id: true,
            answer: true,
            prompt: { select: { text: true } },
            profile: { select: { userId: true } },
          },
        })
      : Promise.resolve([]),
  ]);

  return entries.map(({ context, ownerUserId }) => {
    const target = context?.target;
    if (!context || !target?.id) return context;
    const owned = (row: { profile: { userId: string } }): boolean =>
      row.profile.userId === ownerUserId;
    let item: OpeningItem | undefined;
    if (target.type === 'photo') {
      const row = photos.find((p) => p.id === target.id && owned(p));
      if (row) item = { type: 'photo', url: row.url };
    } else if (target.type === 'prompt' || target.type === 'voice') {
      const row = prompts.find((p) => p.id === target.id && owned(p));
      if (row) {
        item =
          target.type === 'prompt'
            ? { type: 'prompt', question: row.prompt.text, answer: row.answer }
            : { type: 'voice', question: row.prompt.text };
      }
    }
    return item ? { ...context, item } : context;
  });
}
