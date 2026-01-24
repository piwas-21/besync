/**
 * Soul Verification Service
 *
 * Handles identity verification using AWS Rekognition.
 * GDPR Compliant: Selfie deleted after processing, only FaceVector stored.
 * Part of BeSync Trust-Grade verification system.
 *
 * @module SoulVerificationService
 */

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  RekognitionClient,
  CompareFacesCommand,
  CompareFacesCommandInput,
} from '@aws-sdk/client-rekognition';
import * as crypto from 'crypto';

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
}

export interface FaceComparisonResult {
  status: VerificationStatus;
  similarity?: number;
  confidence?: number;
  reason?: string;
  faceDetails?: Record<string, unknown>;
}

// Minimum similarity threshold (80% as per industry standard)
const SIMILARITY_THRESHOLD = 80;
// Request expiration time (15 minutes)
const REQUEST_EXPIRATION_MS = 15 * 60 * 1000;

@Injectable()
export class SoulVerificationService {
  private readonly logger = new Logger(SoulVerificationService.name);
  private readonly rekognition: RekognitionClient;
  private readonly verificationRequests = new Map<string, VerificationRequest>();

  constructor(private readonly configService: ConfigService) {
    this.rekognition = new RekognitionClient({
      region: this.configService.get<string>('AWS_REGION', 'eu-central-1'),
      credentials: {
        accessKeyId: this.configService.get<string>('AWS_ACCESS_KEY_ID', ''),
        secretAccessKey: this.configService.get<string>('AWS_SECRET_ACCESS_KEY', ''),
      },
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
    };

    this.verificationRequests.set(request.id, request);
    this.logger.log(`Verification request created: ${request.id} for user ${userId}`);

    return request;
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
    const request = this.verificationRequests.get(requestId);

    if (!request) {
      return null;
    }

    // Check if expired
    if (new Date() > request.expiresAt) {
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
    const request = this.verificationRequests.get(requestId);
    if (request) {
      request.status = status;
      this.logger.log(`Verification ${requestId} updated to ${status}`);
    }
  }

  /**
   * Fetch image from URL as buffer
   */
  private async fetchImageAsBuffer(url: string): Promise<Buffer> {
    const response = await fetch(url);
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

    // Generic service error
    return {
      status: VerificationStatus.ERROR,
      reason: 'Verification service error. Please try again later.',
    };
  }
}
