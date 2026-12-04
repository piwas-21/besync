/**
 * Photo write transactions used by PhotoService. Every writer of a profile's
 * photo rows takes the per-profile advisory lock first.
 *
 * @module Identity/Services
 */

import { NotFoundException } from '@nestjs/common';
import type { Prisma } from '../../../../prisma/generated/prisma/client';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { StorageService } from '../../../common/storage';
import { MAX_PHOTOS, PhotoConfirmOptions, tooManyPhotos } from './photo-helpers';

/**
 * Per-profile advisory lock (released at commit/rollback). Every writer of a profile's photo
 * rows (confirm, delete, setPrimary, reorder) takes it first, so "exactly one primary", the
 * photo cap and the ordering are decided on rows as an earlier writer left them.
 */
export async function lockProfilePhotos(
  tx: Prisma.TransactionClient,
  profileId: string
): Promise<void> {
  const lockKey = `photos:${profileId}`;
  await tx.$queryRaw`SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext(${lockKey}))) AS advisory`;
}

/**
 * Insert the photo under a per-profile lock so concurrent confirms are
 * serialised: the MAX_PHOTOS cap and "exactly one primary" are decided on
 * the rows as they are after any earlier confirm committed.
 */
export function createPhotoRow(
  prisma: PrismaService,
  storage: StorageService,
  profileId: string,
  photoId: string,
  finalKey: string,
  options?: PhotoConfirmOptions
) {
  return prisma.$transaction(async (tx) => {
    await lockProfilePhotos(tx, profileId);

    const count = await tx.photo.count({ where: { profileId } });
    if (count >= MAX_PHOTOS) {
      throw tooManyPhotos();
    }

    // The profile always has a lead photo: the first photo is primary, and so
    // is any photo uploaded to a profile that has none flagged (legacy data).
    const primaryCount = await tx.photo.count({ where: { profileId, isPrimary: true } });
    const isPrimary = (options?.isPrimary ?? false) || primaryCount === 0;
    const replacesLead = isPrimary && count > 0;

    if (replacesLead && primaryCount > 0) {
      await tx.photo.updateMany({
        where: { profileId, isPrimary: true },
        data: { isPrimary: false },
      });
    }
    const photo = await tx.photo.create({
      data: {
        id: photoId,
        profileId,
        // Always the final, immutable object: this is what verification compares
        url: storage.getPublicUrl(finalKey),
        isPrimary,
        isLive: options?.isLive ?? false,
        order: count,
      },
    });
    return { photo, leadChanged: replacesLead };
  });
}

/** Delete the row, promote a primary if needed and close the ordering gap. */
export function removePhotoRow(prisma: PrismaService, profileId: string, photoId: string) {
  return prisma.$transaction(async (tx) => {
    await lockProfilePhotos(tx, profileId);
    await tx.photo.delete({ where: { id: photoId } });

    const remaining = await tx.photo.findMany({
      where: { profileId },
      orderBy: [{ order: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
    });

    // A profile with photos always has a primary: promote the next photo
    // when the primary went away (or none was ever flagged).
    const next = remaining[0];
    if (next && !remaining.some((p) => p.isPrimary)) {
      await tx.photo.update({ where: { id: next.id }, data: { isPrimary: true } });
    }

    // Close the gap in the ordering
    await Promise.all(
      remaining.map((p, index) => tx.photo.update({ where: { id: p.id }, data: { order: index } }))
    );
  });
}

/** Swap the primary flag atomically so the profile never ends up without a primary. */
export function swapPrimaryPhoto(prisma: PrismaService, profileId: string, photoId: string) {
  return prisma.$transaction(async (tx) => {
    await lockProfilePhotos(tx, profileId);
    // Re-check under the lock: a concurrent delete may have removed it since the read above
    const current = await tx.photo.findFirst({ where: { id: photoId, profileId } });
    if (!current) {
      throw new NotFoundException('Photo not found.');
    }
    await tx.photo.updateMany({
      where: { profileId, isPrimary: true },
      data: { isPrimary: false },
    });
    return tx.photo.update({
      where: { id: photoId },
      data: { isPrimary: true },
    });
  });
}

/** Rewrite the order of the given photo ids. */
export function applyPhotoOrder(prisma: PrismaService, profileId: string, photoIds: string[]) {
  return prisma.$transaction(async (tx) => {
    await lockProfilePhotos(tx, profileId);
    // One statement at a time: a transaction runs on one connection, and node-postgres deprecates
    // queuing a query while another is running (removed in pg@9), so Promise.all is not an option.
    for (const [index, id] of photoIds.entries()) {
      await tx.photo.update({ where: { id }, data: { order: index } });
    }
  });
}
