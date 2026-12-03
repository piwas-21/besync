/**
 * Soul Verification: Rekognition response handling and face-vector hashing.
 *
 * @module SoulVerificationService
 */

import type { CompareFacesCommandOutput } from '@aws-sdk/client-rekognition';
import * as crypto from 'node:crypto';
import { Logger } from '@nestjs/common';
import {
  FaceComparisonResult,
  SIMILARITY_THRESHOLD,
  VerificationStatus,
} from './soul-verification.types';

/** Turn a CompareFaces response into a verification result. */
export function evaluateFaceMatches(
  response: CompareFacesCommandOutput,
  logger: Logger
): FaceComparisonResult {
  // No face matches found
  if (!response.FaceMatches || response.FaceMatches.length === 0) {
    logger.warn('Face comparison: No match found');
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
    logger.warn(`Face comparison: Similarity ${similarity}% below threshold`);
    return {
      status: VerificationStatus.FAILED,
      similarity,
      confidence,
      reason: `Face similarity too low (${similarity.toFixed(1)}%)`,
    };
  }

  logger.log(`Face comparison: VERIFIED (similarity: ${similarity.toFixed(1)}%)`);
  return {
    status: VerificationStatus.VERIFIED,
    similarity,
    confidence,
    faceDetails: bestMatch.Face as Record<string, unknown>,
  };
}

/** Fetch image from URL as buffer */
export async function fetchImageAsBuffer(url: string): Promise<Buffer> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Could not fetch profile photo (HTTP ${response.status})`);
  }
  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

/** Map AWS Rekognition errors to a verification result. */
export function handleComparisonError(error: unknown, logger: Logger): FaceComparisonResult {
  const errorObj = error as { name?: string; message?: string };
  const errorName = errorObj.name || 'UnknownError';
  const errorMessage = errorObj.message || 'Unknown error occurred';

  logger.error(`Face comparison error: ${errorName} - ${errorMessage}`);

  // No face detected in image
  if (errorName === 'InvalidParameterException' && errorMessage.includes('No face detected')) {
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

/**
 * Hash of the comparison result plus a random salt (not reversible, GDPR compliant).
 * Stored instead of the actual image.
 */
export function hashFaceVector(comparisonResult: FaceComparisonResult): string {
  const vectorData = {
    similarity: comparisonResult.similarity,
    confidence: comparisonResult.confidence,
    faceDetails: comparisonResult.faceDetails,
    timestamp: Date.now(),
  };

  const hash = crypto.createHash('sha256');
  hash.update(JSON.stringify(vectorData));
  hash.update(crypto.randomBytes(16)); // Add salt for uniqueness

  return hash.digest('hex');
}

/** Throw-free mapping of a store reservation outcome to the user-facing message. */
export function reservationErrorMessage(outcome: string): string | null {
  switch (outcome) {
    case 'ok':
      return null;
    case 'expired':
      return 'Verification request expired. Please start again.';
    case 'full':
      return 'Too many attempts for this request. Please start again.';
    case 'disallowed':
      return 'Verification request already used. Please start again.';
    default:
      return 'Invalid verification request';
  }
}
