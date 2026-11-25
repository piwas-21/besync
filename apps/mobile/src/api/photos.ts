/**
 * BeSync Photos API
 * Presigned R2 upload flow: request URL -> PUT binary -> confirm.
 * Backend: services/core-api identity/controllers/photo.controller.ts
 */

import apiClient from './client';

export const MAX_PHOTOS = 6;

export const ALLOWED_PHOTO_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
] as const;

export interface PhotoRecord {
  id: string;
  url: string;
  isPrimary: boolean;
  isLive: boolean;
  order: number;
  createdAt: string;
}

interface PresignedUpload {
  url: string;
  key: string;
  expiresIn: number;
  photoId: string;
}

/** Normalise a picker mime type to one the backend accepts (defaults to JPEG). */
export const resolveContentType = (mimeType?: string | null): string => {
  const normalised = (mimeType ?? '').toLowerCase();
  return (ALLOWED_PHOTO_TYPES as readonly string[]).includes(normalised)
    ? normalised
    : 'image/jpeg';
};

export const photosApi = {
  list: async (): Promise<PhotoRecord[]> => {
    const response = await apiClient.get<PhotoRecord[]>('/photos');
    return response.data;
  },

  requestUpload: async (contentType: string): Promise<PresignedUpload> => {
    const response = await apiClient.post<PresignedUpload>('/photos/upload', { contentType });
    return response.data;
  },

  putToPresignedUrl: async (uploadUrl: string, fileUri: string, contentType: string) => {
    const fileResponse = await fetch(fileUri);
    const blob = await fileResponse.blob();
    const putResponse = await fetch(uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': contentType },
      body: blob,
    });
    if (!putResponse.ok) {
      throw new Error(`Upload failed (${putResponse.status})`);
    }
  },

  confirm: async (photoId: string): Promise<PhotoRecord> => {
    const response = await apiClient.post<PhotoRecord>(`/photos/${photoId}/confirm`, {});
    return response.data;
  },

  /** Full presigned flow for one local image. */
  upload: async (fileUri: string, mimeType?: string | null): Promise<PhotoRecord> => {
    const contentType = resolveContentType(mimeType);
    const presigned = await photosApi.requestUpload(contentType);
    await photosApi.putToPresignedUrl(presigned.url, fileUri, contentType);
    return photosApi.confirm(presigned.photoId);
  },

  remove: async (photoId: string): Promise<void> => {
    await apiClient.delete(`/photos/${photoId}`);
  },

  setPrimary: async (photoId: string): Promise<PhotoRecord> => {
    const response = await apiClient.patch<PhotoRecord>(`/photos/${photoId}/primary`);
    return response.data;
  },

  reorder: async (photoIds: string[]): Promise<PhotoRecord[]> => {
    const response = await apiClient.patch<PhotoRecord[]>('/photos/reorder', { photoIds });
    return response.data;
  },
};

export default photosApi;
