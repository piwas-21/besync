import { Logger } from '@nestjs/common';
import type { CompareFacesCommandOutput } from '@aws-sdk/client-rekognition';
import {
  evaluateFaceMatches,
  handleComparisonError,
  hashFaceVector,
  reservationErrorMessage,
} from './soul-face-comparison';
import {
  VerificationStatus,
  isRekognitionImageUrl,
  parseVerificationStatus,
} from './soul-verification.types';

const logger = { warn: jest.fn(), log: jest.fn(), error: jest.fn() } as unknown as Logger;
const response = (matches: unknown): CompareFacesCommandOutput =>
  ({ FaceMatches: matches }) as CompareFacesCommandOutput;

describe('soul face comparison helpers', () => {
  describe('evaluateFaceMatches', () => {
    it('fails when there is no match', () => {
      expect(evaluateFaceMatches(response(undefined), logger).status).toBe(
        VerificationStatus.FAILED
      );
      expect(evaluateFaceMatches(response([]), logger).reason).toBe('Faces do not match');
    });

    it('fails below the similarity threshold', () => {
      const result = evaluateFaceMatches(response([{ Similarity: 79.9 }]), logger);
      expect(result.status).toBe(VerificationStatus.FAILED);
      expect(result.reason).toBe('Face similarity too low (79.9%)');
    });

    it('verifies at or above the threshold and keeps the face details', () => {
      const result = evaluateFaceMatches(
        response([{ Similarity: 91, Face: { Confidence: 99 } }]),
        logger
      );
      expect(result).toEqual({
        status: VerificationStatus.VERIFIED,
        similarity: 91,
        confidence: 99,
        faceDetails: { Confidence: 99 },
      });
    });
  });

  describe('handleComparisonError', () => {
    it('asks for a retry when no face was detected', () => {
      const result = handleComparisonError(
        { name: 'InvalidParameterException', message: 'No face detected in the image' },
        logger
      );
      expect(result.status).toBe(VerificationStatus.RETRY);
    });

    it('asks for a retry on an unsupported image format', () => {
      const result = handleComparisonError({ name: 'InvalidImageFormatException' }, logger);
      expect(result.status).toBe(VerificationStatus.RETRY);
    });

    it('reports anything else as a service error', () => {
      expect(handleComparisonError(new Error('down'), logger).status).toBe(
        VerificationStatus.ERROR
      );
    });
  });

  it('hashFaceVector is a salted sha256 hex digest (two calls differ)', () => {
    const input = { status: VerificationStatus.VERIFIED, similarity: 90 };
    const a = hashFaceVector(input);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(hashFaceVector(input)).not.toBe(a);
  });

  it('reservationErrorMessage maps each store outcome', () => {
    expect(reservationErrorMessage('ok')).toBeNull();
    expect(reservationErrorMessage('expired')).toContain('expired');
    expect(reservationErrorMessage('full')).toContain('Too many attempts');
    expect(reservationErrorMessage('disallowed')).toContain('already used');
    expect(reservationErrorMessage('missing')).toBe('Invalid verification request');
  });

  it('isRekognitionImageUrl accepts jpeg/png only', () => {
    expect(isRekognitionImageUrl('https://cdn/x/a.JPG')).toBe(true);
    expect(isRekognitionImageUrl('https://cdn/x/a.png?v=1')).toBe(true);
    expect(isRekognitionImageUrl('https://cdn/x/a.webp')).toBe(false);
    expect(isRekognitionImageUrl('nope')).toBe(false);
  });

  it('parseVerificationStatus falls back to error for unknown values', () => {
    expect(parseVerificationStatus('verified')).toBe(VerificationStatus.VERIFIED);
    expect(parseVerificationStatus('bogus')).toBe(VerificationStatus.ERROR);
    expect(parseVerificationStatus(undefined)).toBe(VerificationStatus.ERROR);
  });
});
