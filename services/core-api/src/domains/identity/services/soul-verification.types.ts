/**
 * Soul Verification: shared types, constants and small pure helpers.
 *
 * @module SoulVerificationService
 */

/** Rekognition CompareFaces reads JPEG and PNG only. */
export function isRekognitionImageUrl(url: string): boolean {
  try {
    return /\.(jpe?g|png)$/i.test(new URL(url).pathname);
  } catch {
    return false;
  }
}

export enum VerificationStatus {
  PENDING = 'pending',
  VERIFIED = 'verified',
  FAILED = 'failed',
  RETRY = 'retry',
  ERROR = 'error',
  EXPIRED = 'expired',
}

export interface VerificationRequest {
  id: string;
  userId: string;
  status: VerificationStatus;
  createdAt: Date;
  expiresAt: Date;
  /** Selfies submitted against this request (capped at MAX_SELFIE_ATTEMPTS). */
  attempts: number;
}

export interface FaceComparisonResult {
  status: VerificationStatus;
  similarity?: number;
  confidence?: number;
  reason?: string;
  faceDetails?: Record<string, unknown>;
}

/** Outcome of submitting a selfie for a verification request. */
export interface SelfieVerificationOutcome {
  id: string;
  status: VerificationStatus;
  verified: boolean;
  reason?: string;
}

/** The user's persisted verification state. */
export interface UserVerificationState {
  photoVerified: boolean;
  soulIdVerified: boolean;
  phoneVerified: boolean;
}

// Minimum similarity threshold (80% as per industry standard)
export const SIMILARITY_THRESHOLD = 80;
// Request expiration time (15 minutes)
export const REQUEST_EXPIRATION_MS = 15 * 60 * 1000;
// An expired request stays readable this long, so the user still gets "expired" instead of "invalid"
export const EXPIRED_REQUEST_RETENTION_MS = 15 * 60 * 1000;
// Store key of a request: a hash { userId, status, createdAt, expiresAt, attempts } with a TTL
export const requestKey = (requestId: string) => `selfie:request:${requestId}`;
// Selfies per verification request (ERROR / RETRY outcomes allow resubmission)
export const MAX_SELFIE_ATTEMPTS = 3;
// A selfie can be submitted again after these outcomes; FAILED needs a new request.
export const SUBMITTABLE_STATUSES: readonly VerificationStatus[] = [
  VerificationStatus.PENDING,
  VerificationStatus.RETRY,
  VerificationStatus.ERROR,
];

export function parseVerificationStatus(value: string | undefined): VerificationStatus {
  return Object.values(VerificationStatus).includes(value as VerificationStatus)
    ? (value as VerificationStatus)
    : VerificationStatus.ERROR;
}
