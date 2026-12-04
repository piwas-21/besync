/**
 * Read queries behind the conversation list and presence (see ChatService.getUserConversations).
 */

import { PrismaService } from '../../../common/prisma/prisma.service';
import {
  OpeningItemSource,
  attachOpeningItems,
  pickOpeningContext,
} from '../../connection/services/like-opening-context';
import type { ConversationParticipantDto } from '../dto';

const activeUser = { accountStatus: 'ACTIVE' as const, deletedAt: null };

const participantSelect = {
  id: true,
  profile: {
    select: {
      displayName: true,
      photos: {
        // Primary photo first; falls back to the lead photo if none is flagged.
        orderBy: [{ isPrimary: 'desc' as const }, { order: 'asc' as const }],
        take: 1,
        select: { url: true },
      },
    },
  },
};

/** Ids of users the given user has blocked or been blocked by. */
export async function findBlockedPeerIds(
  prisma: Pick<PrismaService, 'block'>,
  userId: string
): Promise<Set<string>> {
  const blocks = await prisma.block.findMany({
    where: { OR: [{ blockerUserId: userId }, { blockedUserId: userId }] },
    select: { blockerUserId: true, blockedUserId: true },
  });
  return new Set(
    blocks.map((b) => (b.blockerUserId === userId ? b.blockedUserId : b.blockerUserId))
  );
}

function fetchMatches(
  prisma: Pick<PrismaService, 'match'>,
  userId: string,
  status: 'ACTIVE' | 'UNMATCHED',
  take: number
) {
  return prisma.match.findMany({
    where: {
      OR: [{ user1Id: userId }, { user2Id: userId }],
      status,
      user1: activeUser,
      user2: activeUser,
    },
    include: {
      conversation: {
        include: {
          messages: {
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
      },
      user1: { select: participantSelect },
      user2: { select: participantSelect },
    },
    orderBy: {
      conversation: { updatedAt: 'desc' },
    },
    take,
  });
}

export type ConversationMatch = Awaited<ReturnType<typeof fetchMatches>>[number];

/**
 * The user's matches for the conversation list: ACTIVE chats first (up to the limit), closed-kindly
 * (UNMATCHED) ones fill what is left, so newer closed chats can never push an active conversation
 * out of the list.
 */
export async function fetchConversationMatches(
  prisma: Pick<PrismaService, 'match'>,
  userId: string,
  limit: number
): Promise<ConversationMatch[]> {
  const active = await fetchMatches(prisma, userId, 'ACTIVE', limit);
  if (active.length >= limit) return active;
  const seen = new Set(active.map((m) => m.id));
  const closed = await fetchMatches(prisma, userId, 'UNMATCHED', limit - active.length);
  return [...active, ...closed.filter((m) => !seen.has(m.id))];
}

type MatchPair = { user1Id: string; user2Id: string };

/** Likes between the matched pairs that carry a note or point at one photo or prompt (T-070, T-218). */
export function findNoteLikes(prisma: Pick<PrismaService, 'like'>, visible: readonly MatchPair[]) {
  if (visible.length === 0) return Promise.resolve([]);
  // Only the public `note` column is selected; the private note is never read here.
  return prisma.like.findMany({
    where: {
      AND: [
        // A note, or a like that pointed at one photo or prompt (T-218).
        { OR: [{ note: { not: null } }, { targetType: { not: null } }] },
        {
          OR: visible.flatMap((m) => [
            { fromUserId: m.user1Id, toUserId: m.user2Id },
            { fromUserId: m.user2Id, toUserId: m.user1Id },
          ]),
        },
      ],
    },
    select: {
      fromUserId: true,
      toUserId: true,
      note: true,
      targetType: true,
      targetId: true,
      createdAt: true,
    },
  });
}

/** Accepted Sync Signals between the matched pairs (T-225). */
export function findAcceptedSignals(
  prisma: Pick<PrismaService, 'syncSignal'>,
  visible: readonly MatchPair[]
) {
  if (visible.length === 0) return Promise.resolve([]);
  return prisma.syncSignal.findMany({
    where: {
      responded: true,
      OR: visible.flatMap((m) => [
        { fromUserId: m.user1Id, toUserId: m.user2Id },
        { fromUserId: m.user2Id, toUserId: m.user1Id },
      ]),
    },
    select: {
      fromUserId: true,
      toUserId: true,
      message: true,
      targetType: true,
      targetId: true,
      createdAt: true,
    },
  });
}

/**
 * Opening context of each conversation, in the order of `visible`. An accepted Sync Signal made
 * the match, so it wins over likes. The liked photo or prompt belongs to the person who received
 * that like.
 */
export function resolveOpeningContexts(
  source: OpeningItemSource,
  visible: readonly MatchPair[],
  noteLikes: Awaited<ReturnType<typeof findNoteLikes>>,
  acceptedSignals: Awaited<ReturnType<typeof findAcceptedSignals>>
) {
  const baseContexts = visible.map((match) => {
    const samePair = (a: string, b: string) =>
      (a === match.user1Id && b === match.user2Id) || (a === match.user2Id && b === match.user1Id);
    const signalContext = pickOpeningContext(
      acceptedSignals
        .filter((s) => samePair(s.fromUserId, s.toUserId))
        .map((s) => ({
          fromUserId: s.fromUserId,
          note: s.message,
          targetType: s.targetType,
          targetId: s.targetId,
          createdAt: s.createdAt,
        }))
    );
    if (signalContext) return { ...signalContext, source: 'signal' as const };
    return pickOpeningContext(noteLikes.filter((l) => samePair(l.fromUserId, l.toUserId)));
  });
  return attachOpeningItems(
    source,
    baseContexts.map((context, i) => {
      const m = visible[i]!;
      return { context, ownerUserId: context?.fromUserId === m.user1Id ? m.user2Id : m.user1Id };
    })
  );
}

export function toParticipant(user: {
  id: string;
  profile?: { displayName?: string | null; photos?: { url: string }[] } | null;
}): ConversationParticipantDto {
  return {
    id: user.id,
    name: user.profile?.displayName ?? null,
    photoUrl: user.profile?.photos?.[0]?.url ?? null,
  };
}
