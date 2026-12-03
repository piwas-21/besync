/**
 * Photo helpers: constants, types and pure functions used by PhotoService.
 *
 * @module Identity/Services
 */

import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Maximum number of photos per profile */
export const MAX_PHOTOS = 6;

/** Allowed MIME types for photo uploads */
export const ALLOWED_CONTENT_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
];

/** Extensions a staged upload may have, in lookup order */
export const STAGING_EXTENSIONS = ['jpg', 'png', 'webp', 'heic', 'heif'];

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

export interface PhotoConfirmOptions {
  isLive?: boolean;
  isPrimary?: boolean;
}

export function tooManyPhotos(): BadRequestException {
  return new BadRequestException(
    `Maximum ${MAX_PHOTOS} photos allowed. Delete a photo before uploading a new one.`
  );
}

/** Every id must belong to the profile's photos, else 403. */
export function assertPhotoIdsOwned(profilePhotos: { id: string }[], photoIds: string[]): void {
  const profilePhotoIds = new Set(profilePhotos.map((p) => p.id));
  for (const id of photoIds) {
    if (!profilePhotoIds.has(id)) {
      throw new ForbiddenException(`Photo ${id} does not belong to your profile.`);
    }
  }
}

export function toPhotoRecord(p: PhotoRecord): PhotoRecord {
  return {
    id: p.id,
    url: p.url,
    isPrimary: p.isPrimary,
    isLive: p.isLive,
    order: p.order,
    createdAt: p.createdAt,
  };
}

export function isUniqueViolation(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === 'P2002';
}

/**
 * Prisma P2025: an update/delete inside a transaction targeted a row that no
 * longer exists because a concurrent delete won. The photo is gone, so the
 * caller gets 404 rather than a 500. Any other error is rethrown unchanged.
 */
export function mapRecordNotFound(error: unknown): never {
  if ((error as { code?: string } | null)?.code === 'P2025') {
    throw new NotFoundException('Photo not found.');
  }
  throw error;
}

export function isNoSuchKey(error: unknown): boolean {
  const e = error as { name?: string; Code?: string; code?: string } | null;
  return e?.name === 'NoSuchKey' || e?.Code === 'NoSuchKey' || e?.code === 'NoSuchKey';
}

export function getExtensionFromMimeType(mimeType: string): string {
  const map: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/heic': 'heic',
    'image/heif': 'heif',
  };
  return map[mimeType] || 'jpg';
}

/** Extract the object key from a full CDN URL. */
export function extractKeyFromUrl(url: string): string | null {
  try {
    const urlObj = new URL(url);
    // Remove leading slash
    return urlObj.pathname.slice(1);
  } catch {
    return null;
  }
}
