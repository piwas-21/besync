/**
 * Photo confirm flow: staged upload -> immutable final object -> Photo row.
 *
 * @module Identity/Services
 */

import { BadRequestException, ConflictException, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { StorageService } from '../../../common/storage';
import {
  MAX_PHOTOS,
  STAGING_EXTENSIONS,
  UUID_PATTERN,
  PhotoConfirmOptions,
  PhotoRecord,
  isNoSuchKey,
  isUniqueViolation,
  toPhotoRecord,
  tooManyPhotos,
} from './photo-helpers';
import { createPhotoRow } from './photo-transactions';

export interface PhotoConfirmDeps {
  prisma: PrismaService;
  storage: StorageService;
  logger: Logger;
  /** Clears photoVerified when the lead photo changes. */
  invalidatePhotoVerification: (userId: string) => Promise<void>;
}

const NOT_IN_STORAGE = 'Photo not found in storage. The upload may have failed or expired.';

async function findOwnPhoto(deps: PhotoConfirmDeps, profileId: string, photoId: string) {
  return deps.prisma.photo.findFirst({ where: { id: photoId, profileId } });
}

/**
 * Remove the client-writable staging object after it was copied. Failing here
 * is harmless (nothing references the staging key; it also expires with the
 * bucket lifecycle rule on staging/), so it is only logged.
 */
async function removeStagingObject(deps: PhotoConfirmDeps, stagingKey: string): Promise<void> {
  try {
    await deps.storage.deleteObject(stagingKey);
  } catch (error) {
    deps.logger.warn(`Could not delete staging object ${stagingKey}`, error);
  }
}

/** Try to find the staged upload in R2 by trying common extensions. */
async function resolveStagingKey(
  deps: PhotoConfirmDeps,
  userId: string,
  photoId: string
): Promise<string | null> {
  for (const ext of STAGING_EXTENSIONS) {
    const key = deps.storage.generateStagingKey(userId, photoId, ext);
    if (await deps.storage.objectExists(key)) {
      return key;
    }
  }

  return null;
}

/**
 * Confirm a photo upload was completed.
 *
 * Called by the client after successfully uploading to R2.
 * Creates the Photo record in the database with the CDN URL.
 */
export async function confirmPhotoUpload(
  deps: PhotoConfirmDeps,
  userId: string,
  photoId: string,
  options?: PhotoConfirmOptions
): Promise<PhotoRecord> {
  const { prisma, storage } = deps;
  if (!UUID_PATTERN.test(photoId)) {
    throw new BadRequestException('Invalid photo id.');
  }

  const profile = await prisma.profile.findUnique({
    where: { userId },
    include: { photos: true },
  });

  if (!profile) {
    throw new NotFoundException('Profile not found.');
  }

  // Retry of a confirm whose response got lost: same user, same photo -> the
  // existing photo. (Re-PUT bytes can never become a second photo: only one
  // Photo row per id exists.)
  const already = profile.photos.find((p) => p.id === photoId);
  if (already) {
    return toPhotoRecord(already);
  }

  // A photo id that belongs to someone else looks like any unknown id
  const foreign = await prisma.photo.findUnique({
    where: { id: photoId },
    select: { profileId: true },
  });
  if (foreign) {
    throw new NotFoundException('Photo not found.');
  }

  if (profile.photos.length >= MAX_PHOTOS) {
    throw tooManyPhotos();
  }

  // Find the staged upload (try common extensions)
  const stagingKey = await resolveStagingKey(deps, userId, photoId);
  if (!stagingKey) {
    // A concurrent confirm of the same photo may have moved the object already
    const winner = await findOwnPhoto(deps, profile.id, photoId);
    if (winner) return toPhotoRecord(winner);
    throw new NotFoundException(NOT_IN_STORAGE);
  }

  // Immutable copy: the presigned PUT URL stays valid for a few minutes and
  // must not be able to overwrite the bytes of a photo that a selfie was
  // verified against. The final key is random, never presigned for writing,
  // and the staging object is removed right after the copy.
  const extension = stagingKey.slice(stagingKey.lastIndexOf('.') + 1);
  const finalKey = storage.generateFinalPhotoKey(userId, photoId, extension);
  try {
    await storage.copyObject(stagingKey, finalKey);
  } catch (error) {
    // Staging object already consumed by a concurrent confirm of this photo
    if (isNoSuchKey(error)) {
      const winner = await findOwnPhoto(deps, profile.id, photoId);
      if (winner) return toPhotoRecord(winner);
      throw new NotFoundException(NOT_IN_STORAGE);
    }
    throw error;
  }
  await removeStagingObject(deps, stagingKey);

  let photo;
  let leadChanged = false;
  try {
    const created = await createPhotoRow(prisma, storage, profile.id, photoId, finalKey, options);
    photo = created.photo;
    leadChanged = created.leadChanged;
  } catch (error) {
    if (isUniqueViolation(error)) {
      // A concurrent confirm of the same photo won; its row owns the object
      // at its own final key, ours is a surplus copy.
      await storage.deleteObject(finalKey).catch(() => undefined);
      const winner = await findOwnPhoto(deps, profile.id, photoId);
      if (winner) return toPhotoRecord(winner);
      throw new ConflictException('This upload was already confirmed.');
    }
    await storage.deleteObject(finalKey).catch(() => undefined);
    throw error;
  }

  // A new lead photo voids a verification made against the old one
  if (leadChanged) {
    await deps.invalidatePhotoVerification(userId);
  }

  deps.logger.log(`Photo confirmed: ${photoId} for user ${userId} (primary: ${photo.isPrimary})`);

  return toPhotoRecord(photo);
}
