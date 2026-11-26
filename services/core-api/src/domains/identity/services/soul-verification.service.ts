/**
 * Soul Verification Service
 *
 * Handles identity verification using AWS Rekognition.
 * GDPR Compliant: Selfie deleted after processing, only FaceVector stored.
 * Part of BeSync Trust-Grade verification system.
 *
 * Fail closed: a user is only marked verified after a positive face
 * comparison. Any error (missing credentials, AWS outage, unreadable photo)
 * leaves the account unverified. For local development without AWS the
 * comparison can be bypassed with VERIFICATION_DEV_AUTO_APPROVE=true; that
 * flag is ignored when NODE_ENV=production.
 *
 * @module SoulVerificationService
 */

import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  RekognitionClient,
  CompareFacesCommand,
  CompareFacesCommandInput,
} from '@aws-sdk/client-rekognition';
import * as crypto from 'crypto';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { RecordStoreService } from '../../../common/redis/record-store.service';
import { findLeadPhoto, withDerivedPhotoVerified } from './photo-verification';

/** Rekognition CompareFaces reads JPEG and PNG only. */
function isRekognitionImageUrl(url: string): boolean {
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
const SIMILARITY_THRESHOLD = 80;
// Request expiration time (15 minutes)
const REQUEST_EXPIRATION_MS = 15 * 60 * 1000;
// An expired request stays readable this long, so the user still gets "expired" instead of "invalid"
const EXPIRED_REQUEST_RETENTION_MS = 15 * 60 * 1000;
// Store key of a request: a hash { userId, status, createdAt, expiresAt, attempts } with a TTL
const requestKey = (requestId: string) => `selfie:request:${requestId}`;
// Selfies per verification request (ERROR / RETRY outcomes allow resubmission)
const MAX_SELFIE_ATTEMPTS = 3;
// A selfie can be submitted again after these outcomes; FAILED needs a new request.
const SUBMITTABLE_STATUSES: readonly VerificationStatus[] = [
  VerificationStatus.PENDING,
  VerificationStatus.RETRY,
  VerificationStatus.ERROR,
];

@Injectable()
export class SoulVerificationService {
  private readonly logger = new Logger(SoulVerificationService.name);
  private readonly rekognition: RekognitionClient;

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    /** Requests live in Redis (in-process fallback without it), so any instance can serve them. */
    private readonly records: RecordStoreService,
  ) {
    const accessKeyId = this.configService.get<string>('AWS_ACCESS_KEY_ID', '');
    const secretAccessKey = this.configService.get<string>('AWS_SECRET_ACCESS_KEY', '');

    this.rekognition = new RekognitionClient({
      region: this.configService.get<string>('AWS_REGION', 'eu-central-1'),
      // Without explicit keys the SDK falls back to its default chain (IAM role, ...)
      ...(accessKeyId && secretAccessKey
        ? { credentials: { accessKeyId, secretAccessKey } }
        : {}),
    });
  }

  /**
   * Create a new verification request
   * Request expires after 15 minutes
   */
  async createVerificationRequest(userId: string): Promise<VerificationRequest> {
    const request: VerificationRequest = {
      id: crypto.randomUUID(),
      userId,
      status: VerificationStatus.PENDING,
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + REQUEST_EXPIRATION_MS),
      attempts: 0,
    };

    await this.records.create(
      requestKey(request.id),
      {
        userId,
        status: request.status,
        createdAt: String(request.createdAt.getTime()),
        expiresAt: String(request.expiresAt.getTime()),
        attempts: '0',
      },
      REQUEST_EXPIRATION_MS + EXPIRED_REQUEST_RETENTION_MS,
    );
    this.logger.log(`Verification request created: ${request.id} for user ${userId}`);

    return request;
  }

  /**
   * Run a selfie through the whole flow for a logged-in user:
   * validate the request (must be theirs, unexpired, still open), compare the
   * selfie with their real primary profile photo and, only on a positive
   * match, persist photoVerified on the user. soulIdVerified is not touched: it
   * is the separate zero-knowledge Soul ID proof (SoulIdService).
   */
  async submitSelfie(
    userId: string,
    requestId: string,
    selfieBuffer: Buffer,
  ): Promise<SelfieVerificationOutcome> {
    const request = await this.getVerificationStatus(requestId);
    // Same answer for unknown and foreign requests
    if (!request || request.userId !== userId) {
      throw new BadRequestException('Invalid verification request');
    }
    if (request.status === VerificationStatus.EXPIRED) {
      throw new BadRequestException('Verification request expired. Please start again.');
    }
    if (!SUBMITTABLE_STATUSES.includes(request.status)) {
      throw new BadRequestException('Verification request already used. Please start again.');
    }
    // Reserve the attempt before the comparison so parallel uploads cannot exceed the
    // cap: each comparison costs a Rekognition call. One atomic step in the store
    // (owner, still-open status, attempts left, count it), so the cap also holds across
    // instances.
    const reservation = await this.records.reserve(requestKey(requestId), {
      counterField: 'attempts',
      max: MAX_SELFIE_ATTEMPTS,
      match: { userId },
      expiryField: 'expiresAt',
      allowed: { field: 'status', values: SUBMITTABLE_STATUSES },
    });
    if (reservation.outcome === 'expired') {
      throw new BadRequestException('Verification request expired. Please start again.');
    }
    if (reservation.outcome === 'full') {
      throw new BadRequestException('Too many attempts for this request. Please start again.');
    }
    if (reservation.outcome === 'disallowed') {
      throw new BadRequestException('Verification request already used. Please start again.');
    }
    if (reservation.outcome !== 'ok') {
      throw new BadRequestException('Invalid verification request');
    }

    // The photo being compared is pinned here, by id, BEFORE the comparison.
    // The verification is a statement about exactly this photo.
    const leadPhoto = await findLeadPhoto(this.prisma, userId);
    if (!leadPhoto) {
      await this.refundAttempt(requestId); // nothing was compared: do not charge the attempt
      throw new BadRequestException('Add a profile photo before verifying your identity.');
    }
    // Rekognition reads JPEG and PNG only: say so now instead of paying for a failed call
    if (!isRekognitionImageUrl(leadPhoto.url)) {
      await this.refundAttempt(requestId);
      throw new BadRequestException(
        'Your primary photo must be a JPEG or PNG to be verified. Set a JPEG or PNG photo as primary and try again.',
      );
    }

    // leadPhoto.url is the stored final (immutable) object, never a client-writable key
    const result = await this.compareFaces(selfieBuffer, leadPhoto.url);

    let status = result.status;
    let reason = result.reason;

    if (status === VerificationStatus.VERIFIED) {
      // Persist only if the compared photo is STILL the lead (the user may have
      // swapped the primary while the comparison ran). A failed write must not
      // report a verified account either.
      const persisted = await this.markUserVerified(userId, leadPhoto.id);
      if (persisted) {
        // Not stored: no column for it; the selfie itself is never kept (GDPR).
        const faceVector = await this.generateFaceVector(result);
        await this.updateVerificationStatus(requestId, VerificationStatus.VERIFIED, faceVector);
      } else {
        status = VerificationStatus.RETRY;
        reason = 'Your primary photo changed during verification. Please try again.';
        await this.updateVerificationStatus(requestId, status);
      }
    } else {
      await this.updateVerificationStatus(requestId, status);
    }

    return {
      id: requestId,
      status,
      verified: status === VerificationStatus.VERIFIED,
      reason,
    };
  }

  /**
   * Compare selfie with profile photo using AWS Rekognition
   *
   * @param selfieBuffer - Live selfie image buffer
   * @param profilePhotoUrl - URL of profile photo to compare against
   * @returns FaceComparisonResult
   */
  async compareFaces(
    selfieBuffer: Buffer,
    profilePhotoUrl: string,
  ): Promise<FaceComparisonResult> {
    if (this.isDevAutoApproveEnabled()) {
      return this.devAutoApproveComparison();
    }

    try {
      // Fetch profile photo for comparison
      const profilePhotoBuffer = await this.fetchImageAsBuffer(profilePhotoUrl);

      const params: CompareFacesCommandInput = {
        SourceImage: { Bytes: selfieBuffer },
        TargetImage: { Bytes: profilePhotoBuffer },
        SimilarityThreshold: SIMILARITY_THRESHOLD,
      };

      const command = new CompareFacesCommand(params);
      const response = await this.rekognition.send(command);

      // No face matches found
      if (!response.FaceMatches || response.FaceMatches.length === 0) {
        this.logger.warn('Face comparison: No match found');
        return {
          status: VerificationStatus.FAILED,
          reason: 'Faces do not match',
        };
      }

      const bestMatch = response.FaceMatches[0];
      if (!bestMatch) {
        return {
          status: VerificationStatus.FAILED,
          reason: 'Faces do not match',
        };
      }
      const similarity = bestMatch.Similarity ?? 0;
      const confidence = bestMatch.Face?.Confidence ?? 0;

      // Check if similarity meets threshold
      if (similarity < SIMILARITY_THRESHOLD) {
        this.logger.warn(`Face comparison: Similarity ${similarity}% below threshold`);
        return {
          status: VerificationStatus.FAILED,
          similarity,
          confidence,
          reason: `Face similarity too low (${similarity.toFixed(1)}%)`,
        };
      }

      this.logger.log(`Face comparison: VERIFIED (similarity: ${similarity.toFixed(1)}%)`);
      return {
        status: VerificationStatus.VERIFIED,
        similarity,
        confidence,
        faceDetails: bestMatch.Face as Record<string, unknown>,
      };
    } catch (error: unknown) {
      return this.handleComparisonError(error);
    }
  }

  /**
   * DEVELOPMENT ONLY: approves any selfie without looking at it, so the flow
   * can be exercised locally without AWS Rekognition. Only reachable through
   * isDevAutoApproveEnabled().
   */
  private devAutoApproveComparison(): FaceComparisonResult {
    this.logger.warn('VERIFICATION_DEV_AUTO_APPROVE is on: selfie approved WITHOUT face comparison');
    return { status: VerificationStatus.VERIFIED, similarity: 100, confidence: 100 };
  }

  /** The bypass needs VERIFICATION_DEV_AUTO_APPROVE=true and is never honoured in production. */
  private isDevAutoApproveEnabled(): boolean {
    const flag = this.configService.get<string>('VERIFICATION_DEV_AUTO_APPROVE');
    if (String(flag).toLowerCase() !== 'true') return false;
    if (process.env.NODE_ENV === 'production') {
      this.logger.error('VERIFICATION_DEV_AUTO_APPROVE ignored: NODE_ENV is production');
      return false;
    }
    return true;
  }

  /**
   * Generate encrypted face vector from comparison result
   * This is stored instead of the actual image for GDPR compliance
   */
  async generateFaceVector(comparisonResult: FaceComparisonResult): Promise<string> {
    const vectorData = {
      similarity: comparisonResult.similarity,
      confidence: comparisonResult.confidence,
      faceDetails: comparisonResult.faceDetails,
      timestamp: Date.now(),
    };

    // Create hash of face vector (not reversible, GDPR compliant)
    const hash = crypto.createHash('sha256');
    hash.update(JSON.stringify(vectorData));
    hash.update(crypto.randomBytes(16)); // Add salt for uniqueness

    return hash.digest('hex');
  }

  /**
   * Get verification request status
   */
  async getVerificationStatus(requestId: string): Promise<VerificationRequest | null> {
    const record = await this.records.get(requestKey(requestId));
    if (!record) {
      return null;
    }

    const expiresAt = new Date(Number(record.expiresAt));
    const request: VerificationRequest = {
      id: requestId,
      userId: record.userId ?? '',
      status: this.parseStatus(record.status),
      createdAt: new Date(Number(record.createdAt)),
      expiresAt,
      attempts: Number(record.attempts) || 0,
    };

    // Check if expired
    if (new Date() > expiresAt) {
      request.status = VerificationStatus.EXPIRED;
    }

    return request;
  }

  /**
   * Update verification request status
   */
  async updateVerificationStatus(
    requestId: string,
    status: VerificationStatus,
    faceVector?: string,
  ): Promise<void> {
    // Only while the request still exists: never resurrects an expired one
    if (await this.records.setField(requestKey(requestId), 'status', status)) {
      this.logger.log(`Verification ${requestId} updated to ${status}`);
    }
  }

  /** Give back one attempt that was reserved but never used for a comparison. */
  private async refundAttempt(requestId: string): Promise<void> {
    await this.records.adjust(requestKey(requestId), 'attempts', -1);
  }

  private parseStatus(value: string | undefined): VerificationStatus {
    return Object.values(VerificationStatus).includes(value as VerificationStatus)
      ? (value as VerificationStatus)
      : VerificationStatus.ERROR;
  }

  /**
   * Persist a positive selfie verification for ONE photo: photoVerified=true and
   * photoVerifiedPhotoId=<that photo>, but only if it is still the user's lead
   * photo, checked in the same transaction as the write. Returns false (and
   * writes nothing) when the lead changed in the meantime. Even if a swap lands
   * between check and write, reads derive the state from the stored photo id
   * (see photo-verification.ts), so the badge cannot attach to the new photo.
   */
  async markUserVerified(userId: string, comparedPhotoId: string): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const lead = await findLeadPhoto(tx, userId);
      if (lead?.id !== comparedPhotoId) {
        return false;
      }
      await tx.user.update({
        where: { id: userId },
        data: { photoVerified: true, photoVerifiedPhotoId: comparedPhotoId },
      });
      return true;
    });
  }

  /** The user's real verification state: photoVerified is derived (bound to the lead photo). */
  async getUserVerificationState(userId: string): Promise<UserVerificationState> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        photoVerified: true,
        photoVerifiedPhotoId: true,
        soulIdVerified: true,
        phoneVerified: true,
      },
    });
    if (!user) {
      return { photoVerified: false, soulIdVerified: false, phoneVerified: false };
    }
    const { photoVerified } = await withDerivedPhotoVerified(this.prisma, user);
    return {
      photoVerified: photoVerified ?? false,
      soulIdVerified: user.soulIdVerified ?? false,
      phoneVerified: user.phoneVerified ?? false,
    };
  }

  /**
   * Fetch image from URL as buffer
   */
  private async fetchImageAsBuffer(url: string): Promise<Buffer> {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Could not fetch profile photo (HTTP ${response.status})`);
    }
    const arrayBuffer = await response.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }

  /**
   * Handle AWS Rekognition errors
   */
  private handleComparisonError(error: unknown): FaceComparisonResult {
    const errorObj = error as { name?: string; message?: string };
    const errorName = errorObj.name || 'UnknownError';
    const errorMessage = errorObj.message || 'Unknown error occurred';

    this.logger.error(`Face comparison error: ${errorName} - ${errorMessage}`);

    // No face detected in image
    if (
      errorName === 'InvalidParameterException' &&
      errorMessage.includes('No face detected')
    ) {
      return {
        status: VerificationStatus.RETRY,
        reason: 'No face detected in selfie. Please try again with a clear photo.',
      };
    }

    // Rekognition only reads JPEG and PNG (the API also accepts HEIC / WebP uploads)
    if (errorName === 'InvalidImageFormatException') {
      return {
        status: VerificationStatus.RETRY,
        reason: 'Unsupported image format. Please use a JPEG or PNG photo.',
      };
    }

    // Generic service error
    return {
      status: VerificationStatus.ERROR,
      reason: 'Verification service error. Please try again later.',
    };
  }
}
