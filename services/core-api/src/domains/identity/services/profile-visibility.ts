/**
 * Who may see a profile: uniform 404 for unavailable, blocked or paused profiles.
 */

import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { byCodeUnit } from '../../../common/ordering/code-unit-order';

/** Minimal shape needed to decide whether a viewer may see a profile. */
export interface ViewableProfile {
  id: string;
  userId: string;
  user: { accountStatus: string; deletedAt: Date | null; profilePausedAt?: Date | null } | null;
}

async function isMatched(
  prisma: PrismaService,
  viewerId: string,
  ownerId: string
): Promise<boolean> {
  const [user1Id, user2Id] = [viewerId, ownerId].map((id) => id.toLowerCase()).sort(byCodeUnit);
  const match = await prisma.match.findFirst({
    where: { user1Id, user2Id, status: { in: ['ACTIVE', 'UNMATCHED'] } },
    select: { id: true },
  });
  return match !== null;
}

/**
 * Throw NotFound unless `profile` exists, its account is ACTIVE and not deleted,
 * and there is no block between viewer and owner in either direction.
 */
export async function assertViewable(
  prisma: PrismaService,
  viewerId: string,
  profile: ViewableProfile | null
): Promise<void> {
  if (
    !profile ||
    !profile.user ||
    profile.user.accountStatus !== 'ACTIVE' ||
    profile.user.deletedAt
  ) {
    throw new NotFoundException('Profile not found');
  }

  if (profile.userId === viewerId) return;

  const block = await prisma.block.findFirst({
    where: {
      OR: [
        { blockerUserId: viewerId, blockedUserId: profile.userId },
        { blockerUserId: profile.userId, blockedUserId: viewerId },
      ],
    },
    select: { id: true },
  });
  if (block) {
    throw new NotFoundException('Profile not found');
  }

  // T-075: a paused profile is only visible to its owner and to people it is matched with;
  // everyone else gets the same 404 as for an unavailable profile.
  if (profile.user.profilePausedAt && !(await isMatched(prisma, viewerId, profile.userId))) {
    throw new NotFoundException('Profile not found');
  }
}
