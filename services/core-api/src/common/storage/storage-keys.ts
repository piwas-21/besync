/**
 * Object key layouts and the bulk-delete safety check of the R2 storage.
 * Pure functions; StorageService delegates to them.
 *
 * @module Common/Storage
 */

import { randomBytes, randomUUID } from 'node:crypto';

/** `photos/<id>/`: ends with a slash and names at least two path segments. */
export function isSafeFolderPrefix(prefix: string): boolean {
  return prefix.endsWith('/') && prefix.split('/').filter(Boolean).length >= 2;
}

/** True for the errors S3/R2 raise when an object does not exist. */
export function isNotFoundError(error: unknown): boolean {
  const e = error as { name?: string; $metadata?: { httpStatusCode?: number } };
  return e?.name === 'NotFound' || e?.name === 'NoSuchKey' || e?.$metadata?.httpStatusCode === 404;
}

/**
 * Pattern: photos/{userId}/{photoId}.{ext}
 * (legacy layout; new uploads use staging + final keys below)
 */
export const photoKey = (userId: string, photoId: string, extension = 'jpg'): string =>
  `photos/${userId}/${photoId}.${extension}`;

/**
 * Key a client uploads to through a presigned PUT.
 *
 * Pattern: staging/{userId}/{photoId}.{ext}
 * Writable by the client for the lifetime of the URL, so nothing may ever
 * reference it: the server copies it to a final key first.
 */
export const stagingKey = (userId: string, photoId: string, extension = 'jpg'): string =>
  `staging/${userId}/${photoId}.${extension}`;

/**
 * Immutable key a photo is served and verified from.
 *
 * Pattern: photos/{userId}/{photoId}-{random}.{ext}
 * Never handed out in a presigned PUT, and the random part cannot be guessed,
 * so nobody can write to it after the server copied the staged upload there.
 */
export const finalPhotoKey = (userId: string, photoId: string, extension = 'jpg'): string =>
  `photos/${userId}/${photoId}-${randomBytes(16).toString('hex')}.${extension}`;

/**
 * Pattern: verification/{userId}/{timestamp}.jpg
 * These are temporary — auto-deleted after verification.
 */
export const verificationKey = (userId: string): string =>
  `verification/${userId}/${Date.now()}.jpg`;

/** Pattern: voice/{userId}/{promptId}.m4a */
export const voiceKey = (userId: string, promptId: string): string =>
  `voice/${userId}/${promptId}.m4a`;

/**
 * Key a client uploads a chat voice message to (T-121).
 *
 * Pattern: voice/{userId}/chat-upload/{uuid}.m4a
 * Client-writable while the presigned PUT lives, so it is never played or stored on a message:
 * the server copies it to a fresh `chat/` key on send. Ops can put a 1-day lifecycle rule on
 * the `chat-upload/` prefix to remove uploads that were never sent.
 */
export const chatVoiceUploadKey = (userId: string): string =>
  `voice/${userId}/chat-upload/${randomUUID()}.m4a`;

/**
 * Key of a private chat voice message (T-121).
 *
 * Pattern: voice/{userId}/chat/{uuid}.m4a
 * Under the `voice/{userId}/` prefix, so the account purge removes it. Never public: it is
 * played through a presigned GET URL.
 */
export const chatVoiceKey = (userId: string): string => `voice/${userId}/chat/${randomUUID()}.m4a`;
