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
} from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { StorageService, PresignedUrlResult } from '../../../common/storage';
import * as crypto from 'crypto';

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
    const key = this.storage.generatePhotoKey(userId, photoId, extension);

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
    const profile = await this.prisma.profile.findUnique({
      where: { userId },
      include: { photos: true },
    });

    if (!profile) {
      throw new NotFoundException('Profile not found.');
    }

    // Determine the storage key (try common extensions)
    const key = await this.resolvePhotoKey(userId, photoId);
    if (!key) {
      throw new NotFoundException(
        'Photo not found in storage. The upload may have failed or expired.',
      );
    }

    // Determine ordering and primary status
    const currentPhotoCount = profile.photos.length;
    const isPrimary =
      options?.isPrimary ?? currentPhotoCount === 0; // First photo is primary by default
    const order = currentPhotoCount;

    // If setting as primary, unset current primary
    if (isPrimary && currentPhotoCount > 0) {
      // The verified face is no longer the primary photo
      await this.invalidatePhotoVerification(userId);
      await this.prisma.photo.updateMany({
        where: { profileId: profile.id, isPrimary: true },
        data: { isPrimary: false },
      });
    }

    // Create the photo record
    const photo = await this.prisma.photo.create({
      data: {
        id: photoId,
        profileId: profile.id,
        url: this.storage.getPublicUrl(key),
        isPrimary,
        isLive: options?.isLive ?? false,
        order,
      },
    });

    this.logger.log(
      `Photo confirmed: ${photoId} for user ${userId} (primary: ${isPrimary})`,
    );

    return {
      id: photo.id,
      url: photo.url,
      isPrimary: photo.isPrimary,
      isLive: photo.isLive,
      order: photo.order,
      createdAt: photo.createdAt,
    };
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

    const photo = await this.prisma.photo.findFirst({
      where: { id: photoId, profileId: profile.id },
    });

    if (!photo) {
      throw new NotFoundException('Photo not found.');
    }

    // Dropping the primary photo voids a selfie verification made against it.
    // Done first: if a later step fails the user merely has to re-verify.
    if (photo.isPrimary) {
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

    // Delete from database
    await this.prisma.photo.delete({ where: { id: photoId } });

    // If deleted photo was primary, promote the next one
    if (photo.isPrimary) {
      const nextPhoto = await this.prisma.photo.findFirst({
        where: { profileId: profile.id },
        orderBy: { order: 'asc' },
      });

      if (nextPhoto) {
        await this.prisma.photo.update({
          where: { id: nextPhoto.id },
          data: { isPrimary: true },
        });
      }
    }

    // Reorder remaining photos
    const remainingPhotos = await this.prisma.photo.findMany({
      where: { profileId: profile.id },
      orderBy: { order: 'asc' },
    });

    await Promise.all(
      remainingPhotos.map((p: { id: string }, index: number) =>
        this.prisma.photo.update({
          where: { id: p.id },
          data: { order: index },
        }),
      ),
    );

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

    // Unset current primary
    await this.prisma.photo.updateMany({
      where: { profileId: profile.id, isPrimary: true },
      data: { isPrimary: false },
    });

    // Set new primary
    const updated = await this.prisma.photo.update({
      where: { id: photoId },
      data: { isPrimary: true },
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
    await Promise.all(
      photoIds.map((id: string, index: number) =>
        this.prisma.photo.update({
          where: { id },
          data: { order: index },
        }),
      ),
    );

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
      data: { photoVerified: false },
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
    const deletedCount = await this.storage.deleteByPrefix(`photos/${userId}/`);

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
   * Try to find the photo in R2 by trying common extensions.
   */
  private async resolvePhotoKey(
    userId: string,
    photoId: string,
  ): Promise<string | null> {
    const extensions = ['jpg', 'png', 'webp', 'heic', 'heif'];

    for (const ext of extensions) {
      const key = this.storage.generatePhotoKey(userId, photoId, ext);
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
