/**
 * Storage Service — Cloudflare R2 (S3-Compatible)
 *
 * Provides presigned URL generation, direct upload/download, and object
 * lifecycle management for Cloudflare R2 buckets using the AWS S3 SDK.
 *
 * Architecture:
 * - Mobile → presigned PUT URL → R2 (direct upload, no server bottleneck)
 * - R2 → Cloudflare CDN → Mobile (zero-egress delivery)
 * - NestJS only orchestrates: URL generation, DB updates, moderation
 *
 * @module Common/Storage
 */

import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  CopyObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
} from '@aws-sdk/client-s3';
import { randomBytes, randomUUID } from 'crypto';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

export interface PresignedUrlResult {
  /** The presigned URL for the client to use */
  url: string;
  /** The object key in R2 */
  key: string;
  /** URL expiration time in seconds */
  expiresIn: number;
}

export interface StorageObject {
  key: string;
  size: number;
  lastModified: Date;
}

/** ListObjectsV2 returns at most this many keys per call. */
const DELETE_PAGE_SIZE = 1000;
const DELETE_CONCURRENCY = 25;
/** Upper bound on list/delete rounds for one prefix (1000 objects each). */
const MAX_DELETE_ROUNDS = 100;

/** `photos/<id>/`: ends with a slash and names at least two path segments. */
function isSafeFolderPrefix(prefix: string): boolean {
  return prefix.endsWith('/') && prefix.split('/').filter(Boolean).length >= 2;
}

@Injectable()
export class StorageService implements OnModuleInit {
  private readonly logger = new Logger(StorageService.name);
  private client!: S3Client;
  private bucket!: string;
  private publicUrl!: string;

  constructor(private readonly config: ConfigService) {}

  onModuleInit(): void {
    const accountId = this.config.get<string>('R2_ACCOUNT_ID');
    const accessKeyId = this.config.get<string>('R2_ACCESS_KEY_ID');
    const secretAccessKey = this.config.get<string>('R2_SECRET_ACCESS_KEY');
    this.bucket = this.config.get<string>('R2_BUCKET_NAME', 'besync-photos');
    this.publicUrl = this.config.get<string>('R2_PUBLIC_URL', 'https://storage.besync.app');

    if (!accountId || !accessKeyId || !secretAccessKey) {
      this.logger.warn(
        'R2 credentials not configured — storage operations will fail. ' +
          'Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY in .env'
      );
      // Create a dummy client to avoid null checks everywhere
      // Operations will fail gracefully with descriptive errors
      this.client = new S3Client({
        region: 'auto',
        endpoint: 'https://dummy.r2.cloudflarestorage.com',
      });
      return;
    }

    this.client = new S3Client({
      region: 'auto',
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });

    this.logger.log(`R2 Storage initialized — bucket: ${this.bucket}, CDN: ${this.publicUrl}`);
  }

  // ============================================================
  // PRESIGNED URLs (Client-side upload/download)
  // ============================================================

  /**
   * Generate a presigned PUT URL for client-side upload.
   *
   * Flow: NestJS generates URL → mobile uploads directly to R2
   * This avoids routing large files through the API server.
   *
   * @param key - Object key (e.g., "photos/{userId}/{photoId}.jpg")
   * @param contentType - MIME type (e.g., "image/jpeg")
   * @param expiresIn - URL validity in seconds (default: 300 = 5 min)
   */
  async getPresignedUploadUrl(
    key: string,
    contentType: string,
    expiresIn = 300
  ): Promise<PresignedUrlResult> {
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: contentType,
    });

    const url = await getSignedUrl(this.client, command, { expiresIn });

    return { url, key, expiresIn };
  }

  /**
   * Generate a presigned GET URL for private content access.
   *
   * Use for: private photos, vault content, moderation review.
   * Public photos should use getPublicUrl() via CDN.
   *
   * @param key - Object key
   * @param expiresIn - URL validity in seconds (default: 3600 = 1 hour)
   */
  async getPresignedDownloadUrl(key: string, expiresIn = 3600): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
    });

    return getSignedUrl(this.client, command, { expiresIn });
  }

  // ============================================================
  // PUBLIC URL (CDN delivery)
  // ============================================================

  /**
   * Get the public CDN URL for an object.
   *
   * R2 + Cloudflare CDN delivers with zero egress costs.
   * Use for: profile photos, discovery cards, chat media.
   */
  getPublicUrl(key: string): string {
    return `${this.publicUrl}/${key}`;
  }

  // ============================================================
  // OBJECT OPERATIONS
  // ============================================================

  /**
   * Delete an object from R2.
   *
   * Used by: GDPR deletion, photo removal, account cleanup.
   */
  async deleteObject(key: string): Promise<void> {
    const command = new DeleteObjectCommand({
      Bucket: this.bucket,
      Key: key,
    });

    await this.client.send(command);
    // No key in the log: keys embed user ids (GDPR: logs must not carry personal identifiers)
    this.logger.debug('Deleted object');
  }

  /**
   * Server-side copy within the bucket (S3 CopyObject, supported by R2).
   *
   * Used to turn a client-writable staging upload into an immutable final
   * object. Content type and metadata are carried over.
   */
  async copyObject(sourceKey: string, destinationKey: string): Promise<void> {
    const command = new CopyObjectCommand({
      Bucket: this.bucket,
      Key: destinationKey,
      // "bucket/key", URL-encoded per path segment as the S3 API requires
      CopySource: `${this.bucket}/${sourceKey.split('/').map(encodeURIComponent).join('/')}`,
    });

    await this.client.send(command);
    this.logger.debug('Copied object'); // no keys: they embed user ids
  }

  /**
   * Delete EVERY object under a prefix (not just the first listing page).
   *
   * Used by: GDPR "right to erasure" (account purge) - delete all objects of a user.
   * Safe to re-run: deleting nothing returns 0. The prefix must be a "folder" with at least two
   * segments (e.g. `photos/<userId>/`), so an empty user id can never turn into `photos/`.
   * Throws if a delete fails or the prefix keeps refilling (no unbounded loop); the caller retries.
   */
  async deleteByPrefix(prefix: string): Promise<number> {
    if (!isSafeFolderPrefix(prefix)) {
      throw new Error('Refusing to bulk delete with an unsafe prefix');
    }

    let deleted = 0;
    for (let round = 0; round < MAX_DELETE_ROUNDS; round++) {
      const objects = await this.listObjects(prefix, DELETE_PAGE_SIZE);
      for (let i = 0; i < objects.length; i += DELETE_CONCURRENCY) {
        const chunk = objects.slice(i, i + DELETE_CONCURRENCY);
        await Promise.all(chunk.map((obj) => this.deleteObject(obj.key)));
      }
      deleted += objects.length;
      // A listing shorter than a full page was the last one
      if (objects.length < DELETE_PAGE_SIZE) {
        if (deleted > 0) {
          // Count only: the prefix embeds a user id
          this.logger.log(`Bulk deleted ${deleted} objects`);
        }
        return deleted;
      }
    }
    throw new Error(`Bulk delete gave up after ${MAX_DELETE_ROUNDS} rounds`);
  }

  /**
   * Check if an object exists.
   */
  async objectExists(key: string): Promise<boolean> {
    try {
      const command = new HeadObjectCommand({
        Bucket: this.bucket,
        Key: key,
      });
      await this.client.send(command);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Size in bytes of an object, or null when it does not exist (HEAD).
   * Any other failure (network, credentials) is thrown, so "missing" is never guessed.
   */
  async getObjectSize(key: string): Promise<number | null> {
    try {
      const response = await this.client.send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: key })
      );
      return response.ContentLength ?? 0;
    } catch (error) {
      const e = error as { name?: string; $metadata?: { httpStatusCode?: number } };
      if (
        e?.name === 'NotFound' ||
        e?.name === 'NoSuchKey' ||
        e?.$metadata?.httpStatusCode === 404
      ) {
        return null;
      }
      throw error;
    }
  }

  /**
   * List objects with a given prefix.
   *
   * Used by: listing user photos, GDPR data export.
   */
  async listObjects(prefix: string, maxKeys = 100): Promise<StorageObject[]> {
    const command = new ListObjectsV2Command({
      Bucket: this.bucket,
      Prefix: prefix,
      MaxKeys: maxKeys,
    });

    const response = await this.client.send(command);

    return (response.Contents || []).map((obj) => ({
      key: obj.Key!,
      size: obj.Size || 0,
      lastModified: obj.LastModified || new Date(),
    }));
  }

  // ============================================================
  // UTILITY
  // ============================================================

  /**
   * Generate a standardized object key for user photos.
   *
   * Pattern: photos/{userId}/{photoId}.{ext}
   * (legacy layout; new uploads use staging + final keys below)
   */
  generatePhotoKey(userId: string, photoId: string, extension = 'jpg'): string {
    return `photos/${userId}/${photoId}.${extension}`;
  }

  /**
   * Key a client uploads to through a presigned PUT.
   *
   * Pattern: staging/{userId}/{photoId}.{ext}
   * Writable by the client for the lifetime of the URL, so nothing may ever
   * reference it: the server copies it to a final key first.
   */
  generateStagingKey(userId: string, photoId: string, extension = 'jpg'): string {
    return `staging/${userId}/${photoId}.${extension}`;
  }

  /**
   * Immutable key a photo is served and verified from.
   *
   * Pattern: photos/{userId}/{photoId}-{random}.{ext}
   * Never handed out in a presigned PUT, and the random part cannot be guessed,
   * so nobody can write to it after the server copied the staged upload there.
   */
  generateFinalPhotoKey(userId: string, photoId: string, extension = 'jpg'): string {
    return `photos/${userId}/${photoId}-${randomBytes(16).toString('hex')}.${extension}`;
  }

  /**
   * Generate a standardized object key for selfie verification.
   *
   * Pattern: verification/{userId}/{timestamp}.jpg
   * These are temporary — auto-deleted after verification.
   */
  generateVerificationKey(userId: string): string {
    return `verification/${userId}/${Date.now()}.jpg`;
  }

  /**
   * Generate a standardized object key for voice prompts.
   *
   * Pattern: voice/{userId}/{promptId}.m4a
   */
  generateVoiceKey(userId: string, promptId: string): string {
    return `voice/${userId}/${promptId}.m4a`;
  }

  /**
   * Key a client uploads a chat voice message to (T-121).
   *
   * Pattern: voice/{userId}/chat-upload/{uuid}.m4a
   * Client-writable while the presigned PUT lives, so it is never played or stored on a message:
   * the server copies it to a fresh `chat/` key on send. Ops can put a 1-day lifecycle rule on
   * the `chat-upload/` prefix to remove uploads that were never sent.
   */
  generateChatVoiceUploadKey(userId: string): string {
    return `voice/${userId}/chat-upload/${randomUUID()}.m4a`;
  }

  /**
   * Key of a private chat voice message (T-121).
   *
   * Pattern: voice/{userId}/chat/{uuid}.m4a
   * Under the `voice/{userId}/` prefix, so the account purge removes it. Never public: it is
   * played through a presigned GET URL.
   */
  generateChatVoiceKey(userId: string): string {
    return `voice/${userId}/chat/${randomUUID()}.m4a`;
  }
}
