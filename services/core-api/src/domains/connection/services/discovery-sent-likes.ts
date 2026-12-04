/**
 * The user's own live likes, including the private note only the liker may read.
 *
 * @module Connection/Discovery
 */

import type { PrismaService } from '../../../common/prisma/prisma.service';
import { LIKES_LIST_LIMIT } from '../connection.constants';

export async function findSentLikes(
  prisma: Pick<PrismaService, 'like'>,
  userId: string,
  blockedIds: string[]
) {
  const likes = await prisma.like.findMany({
    where: {
      fromUserId: userId,
      expiresAt: { gt: new Date() },
      toUserId: { notIn: blockedIds },
      // T-075: no "listed but 404": a paused recipient's entry returns when they resume
      toUser: { accountStatus: 'ACTIVE', deletedAt: null, profilePausedAt: null },
    },
    select: {
      id: true,
      toUserId: true,
      createdAt: true,
      expiresAt: true,
      targetType: true,
      targetId: true,
      note: true,
      privateNote: true,
    },
    orderBy: { createdAt: 'desc' },
    take: LIKES_LIST_LIMIT,
  });
  return likes.map((l) => ({
    id: l.id,
    toUserId: l.toUserId,
    createdAt: l.createdAt,
    expiresAt: l.expiresAt,
    target: l.targetType ? { type: l.targetType, id: l.targetId } : null,
    note: l.note,
    privateNote: l.privateNote,
  }));
}
