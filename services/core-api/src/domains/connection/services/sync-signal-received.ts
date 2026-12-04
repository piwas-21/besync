/**
 * Read side of received Sync Signals: the query and the mapping to the API shape.
 */

import { PrismaService } from '../../../common/prisma/prisma.service';
import type { SignalTargetType } from '../dto/sync-signal.dto';
import { attachOpeningItems } from './like-opening-context';
import type { ReceivedSignal } from './sync-signal.types';

/**
 * Signals received by a user. Senders that are inactive/deleted, or in a block with the
 * receiver (either direction), are filtered out.
 */
export async function findReceivedSignals(
  prisma: PrismaService,
  userId: string,
  limit: number
): Promise<ReceivedSignal[]> {
  const signals = await prisma.syncSignal.findMany({
    where: {
      toUserId: userId,
      responded: false, // T-225: an accepted signal is a match now
      expiresAt: { gt: new Date() }, // Only non-expired
      fromUser: {
        accountStatus: 'ACTIVE',
        deletedAt: null,
        // T-075: a paused sender's pending signals are hidden (not deleted) until they resume
        profilePausedAt: null,
        // sender blocked the receiver
        blocks: { none: { blockedUserId: userId } },
        // receiver blocked the sender
        blockedBy: { none: { blockerUserId: userId } },
      },
    },
    include: {
      fromUser: {
        select: {
          id: true,
          profile: {
            select: {
              displayName: true,
              photos: {
                where: { isPrimary: true },
                select: { url: true },
                take: 1,
              },
            },
          },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
    take: limit,
  });

  // The reacted item must belong to the receiver (the caller); one batched lookup.
  const contexts = await attachOpeningItems(
    prisma,
    signals.map((s) => ({
      context: s.targetType
        ? {
            fromUserId: s.fromUserId,
            note: '',
            target: { type: s.targetType, id: s.targetId ?? null },
          }
        : null,
      ownerUserId: userId,
    }))
  );

  return signals.map((s, i) => {
    const item = contexts[i]?.item;
    return {
      id: s.id,
      fromUserId: s.fromUserId,
      message: s.message,
      createdAt: s.createdAt,
      senderName: s.fromUser?.profile?.displayName,
      senderPhoto: s.fromUser?.profile?.photos?.[0]?.url,
      targetType: (s.targetType as SignalTargetType | null) ?? null,
      targetId: s.targetId ?? null,
      ...(item ? { item } : {}),
    };
  });
}
