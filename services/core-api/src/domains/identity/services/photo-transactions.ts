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
import { inSequence } from '../../../common/async/in-sequence';

/**
 * Per-profile advisory lock (released at commit/rollback). Every writer of a profile's photo
 * rows (confirm, delete, setPrimary, reorder) takes it first, so "exactly one primary", the
 * photo cap and the ordering are decided on rows as an earlier writer left them.
 */
export async function lockProfilePhotos(
  tx: Prisma.TransactionClient,
  profileId: string
): Promise<void> {
  await profilePhotosLock(tx, profileId);
}

/** The per-profile advisory lock query, as a Prisma operation (usable in a batch transaction). */
function profilePhotosLock(client: Prisma.TransactionClient | PrismaService, profileId: string) {
  const lockKey = `photos:${profileId}`;
  return client.$queryRaw`SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext(${lockKey}))) AS advisory`;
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

    // Close the gap in the ordering. One query at a time: the transaction has a single
    // connection, and pg (deprecated, removed in pg@9) cannot queue a second query on it.
    await inSequence(remaining, (p, index) =>
      tx.photo.update({ where: { id: p.id }, data: { order: index } })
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

/**
 * Rewrite the order of the given photo ids. Nothing read inside decides the writes (ownership is
 * checked before), so this is a batch transaction: Prisma runs the lock and then each update in
 * array order, in one database transaction that rolls back as a whole if one fails.
 */
export function applyPhotoOrder(prisma: PrismaService, profileId: string, photoIds: string[]) {
  return prisma.$transaction([
    profilePhotosLock(prisma, profileId),
    ...photoIds.map((id, index) => prisma.photo.update({ where: { id }, data: { order: index } })),
  ]);
}
