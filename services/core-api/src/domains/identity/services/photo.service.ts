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

import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { StorageService, PresignedUrlResult } from '../../../common/storage';
import * as crypto from 'crypto';
import { pickLeadPhoto } from './photo-verification';
import {
  ALLOWED_CONTENT_TYPES,
  MAX_PHOTOS,
  PhotoConfirmOptions,
  PhotoRecord,
  PhotoUploadRequest,
  assertPhotoIdsOwned,
  extractKeyFromUrl,
  getExtensionFromMimeType,
  mapRecordNotFound,
  toPhotoRecord,
} from './photo-helpers';
import { confirmPhotoUpload } from './photo-confirm';
import { applyPhotoOrder, removePhotoRow, swapPrimaryPhoto } from './photo-transactions';

export type { PhotoUploadRequest, PhotoRecord } from './photo-helpers';

@Injectable()
export class PhotoService {
  private readonly logger = new Logger(PhotoService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService
  ) {}

  /**
   * Generate a presigned upload URL for a new photo.
   *
   * Returns a presigned PUT URL and a pending photo ID.
   * The client uploads directly to R2, then calls confirmUpload().
   */
  async requestUpload(
    userId: string,
    request: PhotoUploadRequest
  ): Promise<PresignedUrlResult & { photoId: string }> {
    // 1. Validate content type
    if (!ALLOWED_CONTENT_TYPES.includes(request.contentType)) {
      throw new BadRequestException(
        `Unsupported content type: ${request.contentType}. Allowed: ${ALLOWED_CONTENT_TYPES.join(', ')}`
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
        `Maximum ${MAX_PHOTOS} photos allowed. Delete a photo before uploading a new one.`
      );
    }

    // 3. Generate photo ID and storage key
    const photoId = crypto.randomUUID();
    const extension = getExtensionFromMimeType(request.contentType);
    // The client only ever gets a URL for a STAGING key; confirmUpload copies the
    // object to a final key that is never writable (see confirmUpload).
    const key = this.storage.generateStagingKey(userId, photoId, extension);

    // 4. Generate presigned URL
    const presigned = await this.storage.getPresignedUploadUrl(key, request.contentType);

    this.logger.debug(`Upload URL generated for user ${userId}, photo ${photoId}`);

    return {
      ...presigned,
      photoId,
    };
  }

  /**
   * Confirm a photo upload was completed (see photo-confirm.ts).
   *
   * Called by the client after successfully uploading to R2.
   * Creates the Photo record in the database with the CDN URL.
   */
  async confirmUpload(
    userId: string,
    photoId: string,
    options?: PhotoConfirmOptions
  ): Promise<PhotoRecord> {
    return confirmPhotoUpload(
      {
        prisma: this.prisma,
        storage: this.storage,
        logger: this.logger,
        invalidatePhotoVerification: (id) => this.invalidatePhotoVerification(id),
      },
      userId,
      photoId,
      options
    );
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

    return profile.photos.map(toPhotoRecord);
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
      const key = extractKeyFromUrl(photo.url);
      if (key) {
        await this.storage.deleteObject(key);
      }
    } catch (error) {
      this.logger.warn(
        `Failed to delete photo from R2: ${photoId}. Proceeding with DB cleanup.`,
        error
      );
    }

    const removal = removePhotoRow(this.prisma, profile.id, photoId);
    await removal.catch((error: unknown) => mapRecordNotFound(error));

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
    const updated = await swapPrimaryPhoto(this.prisma, profile.id, photoId);

    return toPhotoRecord(updated);
  }

  /**
   * Reorder photos.
   */
  async reorderPhotos(userId: string, photoIds: string[]): Promise<PhotoRecord[]> {
    const profile = await this.prisma.profile.findUnique({
      where: { userId },
      include: { photos: true },
    });

    if (!profile) {
      throw new NotFoundException('Profile not found.');
    }

    assertPhotoIdsOwned(profile.photos, photoIds);

    // Update order
    const reorder = applyPhotoOrder(this.prisma, profile.id, photoIds);
    await reorder.catch((error: unknown) => mapRecordNotFound(error));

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

    this.logger.log(`GDPR erasure: deleted ${deletedCount} photos for user ${userId}`);
    return deletedCount;
  }
}
