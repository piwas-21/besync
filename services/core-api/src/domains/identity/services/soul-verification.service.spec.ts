/**
 * Soul Verification Service Tests (TDD)
 *
 * Tests written FIRST following TDD methodology.
 * Uses AWS Rekognition for face comparison.
 * GDPR compliant: selfie deleted after processing.
 *
 * @module SoulVerificationService
 */

import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { SoulVerificationService, VerificationStatus } from './soul-verification.service';

// Mock AWS Rekognition
const mockSend = jest.fn();

jest.mock('@aws-sdk/client-rekognition', () => ({
  RekognitionClient: jest.fn(() => ({
    send: mockSend,
  })),
  CompareFacesCommand: jest.fn((params) => params),
}));

describe('SoulVerificationService', () => {
  let service: SoulVerificationService;
  let configService: ConfigService;

  // Mock global fetch
  global.fetch = jest.fn(() =>
    Promise.resolve({
      arrayBuffer: () => Promise.resolve(new ArrayBuffer(100)),
    }),
  ) as jest.Mock;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SoulVerificationService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              const config: Record<string, string> = {
                AWS_REGION: 'eu-central-1',
                AWS_ACCESS_KEY_ID: 'test-key',
                AWS_SECRET_ACCESS_KEY: 'test-secret',
              };
              return config[key];
            }),
          },
        },
      ],
    }).compile();

    service = module.get<SoulVerificationService>(SoulVerificationService);
    configService = module.get<ConfigService>(ConfigService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('compareFaces', () => {
    const selfieBuffer = Buffer.from('fake-selfie-image');
    const profilePhotoUrl = 'https://storage.besync.app/photos/profile-123.jpg';

    it('should return VERIFIED when faces match with high confidence', async () => {
      mockSend.mockResolvedValue({
        FaceMatches: [
          {
            Similarity: 95.5,
            Face: { Confidence: 99.9 },
          },
        ],
        UnmatchedFaces: [],
      });

      const result = await service.compareFaces(selfieBuffer, profilePhotoUrl);

      expect(result.status).toBe(VerificationStatus.VERIFIED);
      expect(result.similarity).toBeGreaterThan(80);
      expect(result.confidence).toBeGreaterThan(90);
    });

    it('should return FAILED when faces do not match', async () => {
      mockSend.mockResolvedValue({
        FaceMatches: [],
        UnmatchedFaces: [{ Confidence: 99.0 }],
      });

      const result = await service.compareFaces(selfieBuffer, profilePhotoUrl);

      expect(result.status).toBe(VerificationStatus.FAILED);
      expect(result.reason).toBe('Faces do not match');
    });

    it('should return FAILED when similarity is below threshold', async () => {
      mockSend.mockResolvedValue({
        FaceMatches: [
          {
            Similarity: 65.0, // Below 80% threshold
            Face: { Confidence: 99.9 },
          },
        ],
        UnmatchedFaces: [],
      });

      const result = await service.compareFaces(selfieBuffer, profilePhotoUrl);

      expect(result.status).toBe(VerificationStatus.FAILED);
      expect(result.reason).toContain('similarity too low');
    });

    it('should return RETRY when no face detected in selfie', async () => {
      mockSend.mockRejectedValue({
        name: 'InvalidParameterException',
        message: 'No face detected in source image',
      });

      const result = await service.compareFaces(selfieBuffer, profilePhotoUrl);

      expect(result.status).toBe(VerificationStatus.RETRY);
      expect(result.reason).toContain('No face detected');
    });

    it('should handle AWS service errors gracefully', async () => {
      mockSend.mockRejectedValue(new Error('AWS Service Error'));

      const result = await service.compareFaces(selfieBuffer, profilePhotoUrl);

      expect(result.status).toBe(VerificationStatus.ERROR);
      expect(result.reason).toContain('service error');
    });
  });

  describe('createVerificationRequest', () => {
    it('should create a new verification request', async () => {
      const userId = 'user-123';

      const result = await service.createVerificationRequest(userId);

      expect(result.id).toBeDefined();
      expect(result.userId).toBe(userId);
      expect(result.status).toBe(VerificationStatus.PENDING);
      expect(result.expiresAt).toBeDefined();
    });

    it('should set expiration to 15 minutes', async () => {
      const userId = 'user-123';
      const now = Date.now();

      const result = await service.createVerificationRequest(userId);

      const expiresAt = new Date(result.expiresAt).getTime();
      const fifteenMinutes = 15 * 60 * 1000;
      expect(expiresAt - now).toBeGreaterThan(fifteenMinutes - 1000);
      expect(expiresAt - now).toBeLessThan(fifteenMinutes + 1000);
    });
  });

  describe('generateFaceVector', () => {
    it('should generate encrypted face vector from comparison result', async () => {
      const comparisonResult = {
        status: VerificationStatus.VERIFIED,
        similarity: 95.5,
        confidence: 99.9,
        faceDetails: {
          BoundingBox: { Width: 0.5, Height: 0.6, Left: 0.2, Top: 0.1 },
        },
      };

      const faceVector = await service.generateFaceVector(comparisonResult);

      expect(faceVector).toBeDefined();
      expect(typeof faceVector).toBe('string');
      // Should be encrypted/hashed, not raw data
      expect(faceVector.length).toBeGreaterThan(32);
    });
  });
});
