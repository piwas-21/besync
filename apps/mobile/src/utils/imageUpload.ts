/**
 * Image preparation for uploads.
 * Validates the picked type, downsizes to max 1440px on the long edge and
 * re-encodes as JPEG (~0.8). Re-encoding also strips EXIF / GPS metadata.
 */

import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { ALLOWED_PHOTO_TYPES } from '../api/photos';

export const MAX_IMAGE_EDGE = 1440;
export const JPEG_QUALITY = 0.8;

interface PickedImage {
  uri: string;
  width?: number;
  height?: number;
  mimeType?: string | null;
}

const EXTENSION_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
};

/** Throws when the picked image is not an allowed photo type. */
export const assertAllowedImageType = (image: PickedImage): void => {
  const mime = image.mimeType?.toLowerCase();
  const ext = image.uri.split('?')[0].split('.').pop()?.toLowerCase() ?? '';
  const type = mime ?? EXTENSION_TYPES[ext];
  if (!type || !(ALLOWED_PHOTO_TYPES as readonly string[]).includes(type)) {
    throw new Error('Unsupported image type. Please choose a JPEG, PNG, WebP or HEIC photo.');
  }
};

/** Returns a local JPEG uri that is safe and small enough to upload. */
export const prepareImageForUpload = async (image: PickedImage): Promise<string> => {
  const { width, height } = image;
  const longEdge = Math.max(width ?? 0, height ?? 0);
  const actions =
    longEdge > MAX_IMAGE_EDGE
      ? [{ resize: (width ?? 0) >= (height ?? 0) ? { width: MAX_IMAGE_EDGE } : { height: MAX_IMAGE_EDGE } }]
      : [];
  const result = await manipulateAsync(image.uri, actions, {
    compress: JPEG_QUALITY,
    format: SaveFormat.JPEG,
  });
  return result.uri;
};
