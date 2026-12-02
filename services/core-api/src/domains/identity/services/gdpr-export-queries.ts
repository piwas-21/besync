/**
 * GDPR export queries: every read is scoped to ONE user, paged where the set is unbounded.
 *
 * @module Identity/Gdpr
 */

import { PrismaService } from '../../../common/prisma/prisma.service';
import { findAllPaged } from '../../../common/pagination/find-all-paged';

const BY_CREATED = [{ createdAt: 'asc' as const }, { id: 'asc' as const }];

/** The newest messages beyond this are left out of the (synchronous) export and flagged. */
export const MESSAGE_EXPORT_LIMIT = 50_000;

/** Id prefix of the Flex Premium pause log rows in payment_webhook_events (type PREMIUM_PAUSE). */
const PAUSE_EVENT_TYPE = 'PREMIUM_PAUSE';

export async function findExportUser(prisma: PrismaService, userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    include: {
      profile: {
        include: {
          photos: { orderBy: { order: 'asc' } },
          prompts: { orderBy: { order: 'asc' }, include: { prompt: true } },
        },
      },
    },
  });
}

export type ExportUser = NonNullable<Awaited<ReturnType<typeof findExportUser>>>;

export async function fetchExportRows(
  prisma: PrismaService,
  userId: string,
  readVault: () => Promise<Record<string, unknown> | null>
) {
  return Promise.all([
    // Complete sets, read in id-cursor pages so no single query is unbounded.
    findAllPaged((page) =>
      prisma.like.findMany({ where: { fromUserId: userId }, orderBy: BY_CREATED, ...page })
    ),
    findAllPaged((page) =>
      // T-052 / GDPR Art. 15(4): the liker is another person's data. Never select fromUserId,
      // note or privateNote (T-190: the note is the liker's words and may identify them);
      // `id` is only the paging cursor and is dropped in the mapping below.
      prisma.like.findMany({
        where: { toUserId: userId },
        select: {
          id: true,
          createdAt: true,
          targetType: true,
          targetId: true,
          dismissedAt: true,
        },
        orderBy: BY_CREATED,
        ...page,
      })
    ),
    findAllPaged((page) =>
      prisma.block.findMany({
        where: { blockerUserId: userId },
        orderBy: BY_CREATED,
        ...page,
      })
    ),
    findAllPaged((page) =>
      prisma.subscription.findMany({ where: { userId }, orderBy: BY_CREATED, ...page })
    ),
    findAllPaged((page) =>
      prisma.paymentWebhookEvent.findMany({
        where: {
          type: PAUSE_EVENT_TYPE,
          appUserId: userId,
          id: { startsWith: `pause:${userId}:` },
        },
        orderBy: BY_CREATED,
        ...page,
      })
    ),
    findAllPaged((page) =>
      prisma.deviceToken.findMany({ where: { userId }, orderBy: BY_CREATED, ...page })
    ),
    prisma.notificationPreference.findUnique({ where: { userId } }),
    prisma.message.findMany({
      where: { senderId: userId },
      orderBy: { createdAt: 'desc' },
      take: MESSAGE_EXPORT_LIMIT + 1,
      select: {
        id: true,
        conversationId: true,
        content: true,
        isVoiceNote: true,
        isRead: true,
        createdAt: true,
        expiresAt: true,
        fadedAt: true,
        conversation: { select: { match: { select: { user1Id: true, user2Id: true } } } },
      },
    }),
    findAllPaged((page) =>
      prisma.syncSignal.findMany({
        where: { fromUserId: userId },
        orderBy: BY_CREATED,
        ...page,
      })
    ),
    findAllPaged((page) =>
      // T-056 / GDPR Art. 15(4): the sender is another person's data. Never select fromUserId
      // or message; `id` is only the paging cursor and is dropped in the mapping below.
      prisma.syncSignal.findMany({
        where: { toUserId: userId },
        select: {
          id: true,
          createdAt: true,
          expiresAt: true,
          isRead: true,
          readAt: true,
          responded: true,
        },
        orderBy: BY_CREATED,
        ...page,
      })
    ),
    findAllPaged((page) =>
      prisma.report.findMany({ where: { reporterId: userId }, orderBy: BY_CREATED, ...page })
    ),
    findAllPaged((page) =>
      prisma.consentRecord.findMany({ where: { userId }, orderBy: BY_CREATED, ...page })
    ),
    readVault(),
    // T-071: the user's own evenings, the plans they are part of and their own check-ins
    findAllPaged((page) =>
      prisma.dateAvailability.findMany({
        where: { userId },
        orderBy: BY_CREATED,
        ...page,
      })
    ),
    findAllPaged((page) =>
      prisma.datePlan.findMany({
        where: { conversation: { match: { OR: [{ user1Id: userId }, { user2Id: userId }] } } },
        include: {
          conversation: { select: { match: { select: { user1Id: true, user2Id: true } } } },
        },
        orderBy: BY_CREATED,
        ...page,
      })
    ),
    findAllPaged((page) =>
      prisma.dateCheckIn.findMany({ where: { userId }, orderBy: BY_CREATED, ...page })
    ),
    // T-217: the saved Discover filters; their dealbreakers are checked against other people
    prisma.discoveryFilterSettings.findUnique({ where: { userId } }),
  ]);
}

export type ExportRows = Awaited<ReturnType<typeof fetchExportRows>>;
