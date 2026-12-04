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
import { asPromise } from '../../../common/async/as-promise';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { RecordStoreService } from '../../../common/redis/record-store.service';
import { findLeadPhoto } from './photo-verification';
import {
  createRekognitionClient,
  isDevAutoApproveEnabled,
  loadUserVerificationState,
  persistVerifiedPhoto,
} from './soul-verification.store';
import {
  EXPIRED_REQUEST_RETENTION_MS,
  FaceComparisonResult,
  MAX_SELFIE_ATTEMPTS,
  REQUEST_EXPIRATION_MS,
  SIMILARITY_THRESHOLD,
  SUBMITTABLE_STATUSES,
  SelfieVerificationOutcome,
  UserVerificationState,
  VerificationRequest,
  VerificationStatus,
  isRekognitionImageUrl,
  parseVerificationStatus,
  requestKey,
} from './soul-verification.types';
import {
  evaluateFaceMatches,
  fetchImageAsBuffer,
  handleComparisonError,
  hashFaceVector,
  reservationErrorMessage,
} from './soul-face-comparison';

export { VerificationStatus } from './soul-verification.types';
export type {
  VerificationRequest,
  FaceComparisonResult,
  SelfieVerificationOutcome,
  UserVerificationState,
} from './soul-verification.types';

@Injectable()
export class SoulVerificationService {
  private readonly logger = new Logger(SoulVerificationService.name);
  private readonly rekognition: RekognitionClient;

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    /** Requests live in Redis (in-process fallback without it), so any instance can serve them. */
    private readonly records: RecordStoreService
  ) {
    this.rekognition = createRekognitionClient(this.configService);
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
      REQUEST_EXPIRATION_MS + EXPIRED_REQUEST_RETENTION_MS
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
    selfieBuffer: Buffer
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
    const rejection = reservationErrorMessage(reservation.outcome);
    if (rejection) {
      throw new BadRequestException(rejection);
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
        'Your primary photo must be a JPEG or PNG to be verified. Set a JPEG or PNG photo as primary and try again.'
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
        await this.updateVerificationStatus(requestId, VerificationStatus.VERIFIED);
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
  async compareFaces(selfieBuffer: Buffer, profilePhotoUrl: string): Promise<FaceComparisonResult> {
    if (isDevAutoApproveEnabled(this.configService, this.logger)) {
      return this.devAutoApproveComparison();
    }

    try {
      // Fetch profile photo for comparison
      const profilePhotoBuffer = await fetchImageAsBuffer(profilePhotoUrl);

      const params: CompareFacesCommandInput = {
        SourceImage: { Bytes: selfieBuffer },
        TargetImage: { Bytes: profilePhotoBuffer },
        SimilarityThreshold: SIMILARITY_THRESHOLD,
      };

      const command = new CompareFacesCommand(params);
      const response = await this.rekognition.send(command);

      return evaluateFaceMatches(response, this.logger);
    } catch (error: unknown) {
      return handleComparisonError(error, this.logger);
    }
  }

  /**
   * DEVELOPMENT ONLY: approves any selfie without looking at it, so the flow
   * can be exercised locally without AWS Rekognition. Only reachable through
   * isDevAutoApproveEnabled().
   */
  private devAutoApproveComparison(): FaceComparisonResult {
    this.logger.warn(
      'VERIFICATION_DEV_AUTO_APPROVE is on: selfie approved WITHOUT face comparison'
    );
    return { status: VerificationStatus.VERIFIED, similarity: 100, confidence: 100 };
  }

  /**
   * Generate encrypted face vector from comparison result
   * This is stored instead of the actual image for GDPR compliance
   */
  generateFaceVector(comparisonResult: FaceComparisonResult): Promise<string> {
    return asPromise(() => hashFaceVector(comparisonResult));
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
      status: parseVerificationStatus(record.status),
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
  async updateVerificationStatus(requestId: string, status: VerificationStatus): Promise<void> {
    // Only while the request still exists: never resurrects an expired one
    if (await this.records.setField(requestKey(requestId), 'status', status)) {
      this.logger.log(`Verification ${requestId} updated to ${status}`);
    }
  }

  /** Give back one attempt that was reserved but never used for a comparison. */
  private async refundAttempt(requestId: string): Promise<void> {
    await this.records.adjust(requestKey(requestId), 'attempts', -1);
  }

  /**
   * Persist a positive selfie verification for ONE photo, but only if it is still the user's
   * lead photo (checked in the same transaction). Returns false when the lead changed meanwhile.
   */
  markUserVerified(userId: string, comparedPhotoId: string): Promise<boolean> {
    return persistVerifiedPhoto(this.prisma, userId, comparedPhotoId);
  }

  /** The user's real verification state: photoVerified is derived (bound to the lead photo). */
  getUserVerificationState(userId: string): Promise<UserVerificationState> {
    return loadUserVerificationState(this.prisma, userId);
  }
}
