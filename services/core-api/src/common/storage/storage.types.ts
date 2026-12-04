/**
 * Result shapes and limits of the R2 storage service.
 *
 * @module Common/Storage
 */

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
export const DELETE_PAGE_SIZE = 1000;
export const DELETE_CONCURRENCY = 25;
/** Upper bound on list/delete rounds for one prefix (1000 objects each). */
export const MAX_DELETE_ROUNDS = 100;
