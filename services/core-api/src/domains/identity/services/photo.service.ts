/**
 * Photo Service — Photo Upload Orchestration
 *
 * Orchestrates the photo upload lifecycle:
 * 1. Generate presigned URL for client-side upload
 * 2. Confirm upload completion (write to DB)
 * 3. Manage photo ordering and primary selection
 * 4. Handle deletion (including R2 cleanup)
 *
 * @module Identity/Services
 */

import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import type { Prisma } from '../../../../prisma/generated/prisma/client';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { StorageService, PresignedUrlResult } from '../../../common/storage';
import * as crypto from 'crypto';
import { pickLeadPhoto } from './photo-verification';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Maximum number of photos per profile */
const MAX_PHOTOS = 6;

/** Allowed MIME types for photo uploads */
const ALLOWED_CONTENT_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
];

export interface PhotoUploadRequest {
  contentType: string;
  isLive?: boolean;
}

export interface PhotoRecord {
  id: string;
  url: string;
  isPrimary: boolean;
  isLive: boolean;
  order: number;
  createdAt: Date;
}

@Injectable()
export class PhotoService {
  private readonly logger = new Logger(PhotoService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  /**
   * Generate a presigned upload URL for a new photo.
   *
   * Returns a presigned PUT URL and a pending photo ID.
   * The client uploads directly to R2, then calls confirmUpload().
   */
  async requestUpload(
    userId: string,
    request: PhotoUploadRequest,
  ): Promise<PresignedUrlResult & { photoId: string }> {
    // 1. Validate content type
    if (!ALLOWED_CONTENT_TYPES.includes(request.contentType)) {
      throw new BadRequestException(
        `Unsupported content type: ${request.contentType}. Allowed: ${ALLOWED_CONTENT_TYPES.join(', ')}`,
      );
    }

    // 2. Check photo count limit
    const profile = await this.prisma.profile.findUnique({
      where: { userId },
      include: { photos: true },
    });

    if (!profile) {
      throw new NotFoundException('Profile not found. Create a profile first.');
    }

    if (profile.photos.length >= MAX_PHOTOS) {
      throw new BadRequestException(
        `Maximum ${MAX_PHOTOS} photos allowed. Delete a photo before uploading a new one.`,
      );
    }

    // 3. Generate photo ID and storage key
    const photoId = crypto.randomUUID();
    const extension = this.getExtensionFromMimeType(request.contentType);
    // The client only ever gets a URL for a STAGING key; confirmUpload copies the
    // object to a final key that is never writable (see confirmUpload).
    const key = this.storage.generateStagingKey(userId, photoId, extension);

    // 4. Generate presigned URL
    const presigned = await this.storage.getPresignedUploadUrl(
      key,
      request.contentType,
    );

    this.logger.debug(
      `Upload URL generated for user ${userId}, photo ${photoId}`,
    );

    return {
      ...presigned,
      photoId,
    };
  }

  /**
   * Confirm a photo upload was completed.
   *
   * Called by the client after successfully uploading to R2.
   * Creates the Photo record in the database with the CDN URL.
   */
  async confirmUpload(
    userId: string,
    photoId: string,
    options?: { isLive?: boolean; isPrimary?: boolean },
  ): Promise<PhotoRecord> {
    if (!UUID_PATTERN.test(photoId)) {
      throw new BadRequestException('Invalid photo id.');
    }

    const profile = await this.prisma.profile.findUnique({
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
      return this.toRecord(already);
    }

    // A photo id that belongs to someone else looks like any unknown id
    const foreign = await this.prisma.photo.findUnique({
      where: { id: photoId },
      select: { profileId: true },
    });
    if (foreign) {
      throw new NotFoundException('Photo not found.');
    }

    if (profile.photos.length >= MAX_PHOTOS) {
      throw this.tooManyPhotos();
    }

    // Find the staged upload (try common extensions)
    const stagingKey = await this.resolveStagingKey(userId, photoId);
    if (!stagingKey) {
      // A concurrent confirm of the same photo may have moved the object already
      const winner = await this.findOwnPhoto(profile.id, photoId);
      if (winner) return this.toRecord(winner);
      throw new NotFoundException(
        'Photo not found in storage. The upload may have failed or expired.',
      );
    }

    // Immutable copy: the presigned PUT URL stays valid for a few minutes and
    // must not be able to overwrite the bytes of a photo that a selfie was
    // verified against. The final key is random, never presigned for writing,
    // and the staging object is removed right after the copy.
    const extension = stagingKey.slice(stagingKey.lastIndexOf('.') + 1);
    const finalKey = this.storage.generateFinalPhotoKey(userId, photoId, extension);
    try {
      await this.storage.copyObject(stagingKey, finalKey);
    } catch (error) {
      // Staging object already consumed by a concurrent confirm of this photo
      if (this.isNoSuchKey(error)) {
        const winner = await this.findOwnPhoto(profile.id, photoId);
        if (winner) return this.toRecord(winner);
        throw new NotFoundException(
          'Photo not found in storage. The upload may have failed or expired.',
        );
      }
      throw error;
    }
    await this.removeStagingObject(stagingKey);

    let photo;
    let leadChanged = false;
    try {
      const created = await this.createPhotoRow(profile.id, photoId, finalKey, options);
      photo = created.photo;
      leadChanged = created.leadChanged;
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        // A concurrent confirm of the same photo won; its row owns the object
        // at its own final key, ours is a surplus copy.
        await this.storage.deleteObject(finalKey).catch(() => undefined);
        const winner = await this.findOwnPhoto(profile.id, photoId);
        if (winner) return this.toRecord(winner);
        throw new ConflictException('This upload was already confirmed.');
      }
      await this.storage.deleteObject(finalKey).catch(() => undefined);
      throw error;
    }

    // A new lead photo voids a verification made against the old one
    if (leadChanged) {
      await this.invalidatePhotoVerification(userId);
    }

    this.logger.log(
      `Photo confirmed: ${photoId} for user ${userId} (primary: ${photo.isPrimary})`,
    );

    return this.toRecord(photo);
  }

  /**
   * Per-profile advisory lock (released at commit/rollback). Every writer of a profile's photo
   * rows (confirm, delete, setPrimary, reorder) takes it first, so "exactly one primary", the
   * photo cap and the ordering are decided on rows as an earlier writer left them.
   */
  private async lockProfilePhotos(tx: Prisma.TransactionClient, profileId: string): Promise<void> {
    const lockKey = `photos:${profileId}`;
    await tx.$queryRaw`SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext(${lockKey}))) AS advisory`;
  }

  /**
   * Insert the photo under a per-profile lock so concurrent confirms are
   * serialised: the MAX_PHOTOS cap and "exactly one primary" are decided on
   * the rows as they are after any earlier confirm committed.
   */
  private async createPhotoRow(
    profileId: string,
    photoId: string,
    finalKey: string,
    options?: { isLive?: boolean; isPrimary?: boolean },
  ) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockProfilePhotos(tx, profileId);

      const count = await tx.photo.count({ where: { profileId } });
      if (count >= MAX_PHOTOS) {
        throw this.tooManyPhotos();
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
          url: this.storage.getPublicUrl(finalKey),
          isPrimary,
          isLive: options?.isLive ?? false,
          order: count,
        },
      });
      return { photo, leadChanged: replacesLead };
    });
  }

  private tooManyPhotos(): BadRequestException {
    return new BadRequestException(
      `Maximum ${MAX_PHOTOS} photos allowed. Delete a photo before uploading a new one.`,
    );
  }

  private async findOwnPhoto(profileId: string, photoId: string) {
    return this.prisma.photo.findFirst({ where: { id: photoId, profileId } });
  }

  private toRecord(p: PhotoRecord): PhotoRecord {
    return {
      id: p.id,
      url: p.url,
      isPrimary: p.isPrimary,
      isLive: p.isLive,
      order: p.order,
      createdAt: p.createdAt,
    };
  }

  private isUniqueViolation(error: unknown): boolean {
    return (error as { code?: string } | null)?.code === 'P2002';
  }

  /**
   * Prisma P2025: an update/delete inside a transaction targeted a row that no
   * longer exists because a concurrent delete won. The photo is gone, so the
   * caller gets 404 rather than a 500. Any other error is rethrown unchanged.
   */
  private mapRecordNotFound(error: unknown): never {
    if ((error as { code?: string } | null)?.code === 'P2025') {
      throw new NotFoundException('Photo not found.');
    }
    throw error;
  }

  private isNoSuchKey(error: unknown): boolean {
    const e = error as { name?: string; Code?: string; code?: string } | null;
    return e?.name === 'NoSuchKey' || e?.Code === 'NoSuchKey' || e?.code === 'NoSuchKey';
  }

  /**
   * Get all photos for a user.
   */
  async getUserPhotos(userId: string): Promise<PhotoRecord[]> {
    const profile = await this.prisma.profile.findUnique({
      where: { userId },
      include: {
        photos: {
          orderBy: { order: 'asc' },
        },
      },
    });

    if (!profile) {
      throw new NotFoundException('Profile not found.');
    }

    return profile.photos.map((p: { id: string; url: string; isPrimary: boolean; isLive: boolean; order: number; createdAt: Date }) => ({
      id: p.id,
      url: p.url,
      isPrimary: p.isPrimary,
      isLive: p.isLive,
      order: p.order,
      createdAt: p.createdAt,
    }));
  }

  /**
   * Delete a photo.
   *
   * Removes from both R2 storage and the database.
   * If the deleted photo was primary, promotes the next photo.
   */
  async deletePhoto(userId: string, photoId: string): Promise<void> {
    const profile = await this.prisma.profile.findUnique({
      where: { userId },
    });

    if (!profile) {
      throw new NotFoundException('Profile not found.');
    }

    const photos = await this.prisma.photo.findMany({
      where: { profileId: profile.id },
    });
    const photo = photos.find((p) => p.id === photoId);

    if (!photo) {
      throw new NotFoundException('Photo not found.');
    }

    // Deleting the LEAD photo (the primary, or the first one when none is
    // flagged) voids a selfie verification made against it. Done first: if a
    // later step fails the user merely has to re-verify.
    if (pickLeadPhoto(photos)?.id === photoId) {
      await this.invalidatePhotoVerification(userId);
    }

    // Delete from R2 storage
    try {
      const key = this.extractKeyFromUrl(photo.url);
      if (key) {
        await this.storage.deleteObject(key);
      }
    } catch (error) {
      this.logger.warn(
        `Failed to delete photo from R2: ${photoId}. Proceeding with DB cleanup.`,
        error,
      );
    }

    const removal = this.prisma.$transaction(async (tx) => {
      await this.lockProfilePhotos(tx, profile.id);
      await tx.photo.delete({ where: { id: photoId } });

      const remaining = await tx.photo.findMany({
        where: { profileId: profile.id },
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
        remaining.map((p, index) =>
          tx.photo.update({ where: { id: p.id }, data: { order: index } }),
        ),
      );
    });
    await removal.catch((error: unknown) => this.mapRecordNotFound(error));

    this.logger.log(`Photo deleted: ${photoId} for user ${userId}`);
  }

  /**
   * Set a photo as the primary photo.
   */
  async setPrimary(userId: string, photoId: string): Promise<PhotoRecord> {
    const profile = await this.prisma.profile.findUnique({
      where: { userId },
    });

    if (!profile) {
      throw new NotFoundException('Profile not found.');
    }

    const photo = await this.prisma.photo.findFirst({
      where: { id: photoId, profileId: profile.id },
    });

    if (!photo) {
      throw new NotFoundException('Photo not found.');
    }

    // A different primary photo voids a selfie verification made against the old one
    if (!photo.isPrimary) {
      await this.invalidatePhotoVerification(userId);
    }

    // Swap atomically so the profile never ends up without a primary
    const updated = await this.prisma.$transaction(async (tx) => {
      await this.lockProfilePhotos(tx, profile.id);
      // Re-check under the lock: a concurrent delete may have removed it since the read above
      const current = await tx.photo.findFirst({ where: { id: photoId, profileId: profile.id } });
      if (!current) {
        throw new NotFoundException('Photo not found.');
      }
      await tx.photo.updateMany({
        where: { profileId: profile.id, isPrimary: true },
        data: { isPrimary: false },
      });
      return tx.photo.update({
        where: { id: photoId },
        data: { isPrimary: true },
      });
    });

    return {
      id: updated.id,
      url: updated.url,
      isPrimary: updated.isPrimary,
      isLive: updated.isLive,
      order: updated.order,
      createdAt: updated.createdAt,
    };
  }

  /**
   * Reorder photos.
   */
  async reorderPhotos(
    userId: string,
    photoIds: string[],
  ): Promise<PhotoRecord[]> {
    const profile = await this.prisma.profile.findUnique({
      where: { userId },
      include: { photos: true },
    });

    if (!profile) {
      throw new NotFoundException('Profile not found.');
    }

    // Validate all IDs belong to this profile
    const profilePhotoIds = new Set(profile.photos.map((p) => p.id));
    for (const id of photoIds) {
      if (!profilePhotoIds.has(id)) {
        throw new ForbiddenException(`Photo ${id} does not belong to your profile.`);
      }
    }

    // Update order
    const reorder = this.prisma.$transaction(async (tx) => {
      await this.lockProfilePhotos(tx, profile.id);
      for (const [index, id] of photoIds.entries()) {
        await tx.photo.update({ where: { id }, data: { order: index } });
      }
    });
    await reorder.catch((error: unknown) => this.mapRecordNotFound(error));

    const reordered = await this.getUserPhotos(userId);

    // Order only matters for verification when no photo is flagged primary:
    // then the first photo is the one selfies are compared with.
    const hasFlaggedPrimary = profile.photos.some((p) => p.isPrimary);
    if (!hasFlaggedPrimary) {
      const previousLead = [...profile.photos].sort((a, b) => a.order - b.order)[0]?.id;
      if (reordered[0] && reordered[0].id !== previousLead) {
        await this.invalidatePhotoVerification(userId);
      }
    }

    return reordered;
  }

  /**
   * A selfie verification is only valid for the primary photo it was compared
   * with: clear photoVerified when that photo changes or goes away.
   *
   * Only photoVerified is cleared. soulIdVerified belongs to the separate
   * zero-knowledge Soul ID proof (SoulIdService) and is not tied to any photo;
   * selfie verification does not set it.
   */
  private async invalidatePhotoVerification(userId: string): Promise<void> {
    const { count } = await this.prisma.user.updateMany({
      where: { id: userId, photoVerified: true },
      data: { photoVerified: false, photoVerifiedPhotoId: null },
    });
    if (count > 0) {
      this.logger.log(`Selfie verification cleared for user ${userId}: primary photo changed`);
    }
  }

  /**
   * Delete all photos for a user (GDPR erasure).
   */
  async deleteAllUserPhotos(userId: string): Promise<number> {
    await this.invalidatePhotoVerification(userId);

    // Delete from R2
    const deletedCount =
      (await this.storage.deleteByPrefix(`photos/${userId}/`)) +
      (await this.storage.deleteByPrefix(`staging/${userId}/`));

    // Delete from database
    const profile = await this.prisma.profile.findUnique({
      where: { userId },
    });

    if (profile) {
      await this.prisma.photo.deleteMany({
        where: { profileId: profile.id },
      });
    }

    this.logger.log(
      `GDPR erasure: deleted ${deletedCount} photos for user ${userId}`,
    );
    return deletedCount;
  }

  // ============================================================
  // PRIVATE HELPERS
  // ============================================================

  private getExtensionFromMimeType(mimeType: string): string {
    const map: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'image/heic': 'heic',
      'image/heif': 'heif',
    };
    return map[mimeType] || 'jpg';
  }

  /**
   * Remove the client-writable staging object after it was copied. Failing here
   * is harmless (nothing references the staging key; it also expires with the
   * bucket lifecycle rule on staging/), so it is only logged.
   */
  private async removeStagingObject(stagingKey: string): Promise<void> {
    try {
      await this.storage.deleteObject(stagingKey);
    } catch (error) {
      this.logger.warn(`Could not delete staging object ${stagingKey}`, error);
    }
  }

  /**
   * Try to find the staged upload in R2 by trying common extensions.
   */
  private async resolveStagingKey(
    userId: string,
    photoId: string,
  ): Promise<string | null> {
    const extensions = ['jpg', 'png', 'webp', 'heic', 'heif'];

    for (const ext of extensions) {
      const key = this.storage.generateStagingKey(userId, photoId, ext);
      if (await this.storage.objectExists(key)) {
        return key;
      }
    }

    return null;
  }

  /**
   * Extract the object key from a full CDN URL.
   */
  private extractKeyFromUrl(url: string): string | null {
    try {
      const urlObj = new URL(url);
      // Remove leading slash
      return urlObj.pathname.slice(1);
    } catch {
      return null;
    }
  }
}
