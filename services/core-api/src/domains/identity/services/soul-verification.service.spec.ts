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
import { BadRequestException } from '@nestjs/common';
import { SoulVerificationService, VerificationStatus } from './soul-verification.service';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { RedisService } from '../../../common/redis/redis.service';
import { RecordStoreService } from '../../../common/redis/record-store.service';
import {
  connectSecondInstance,
  createDisconnectedRedisService,
  createMockRedisService,
} from '../../../common/redis/testing/mock-redis';

// Mock AWS Rekognition
const mockSend = jest.fn();

jest.mock('@aws-sdk/client-rekognition', () => ({
  RekognitionClient: jest.fn(() => ({
    send: mockSend,
  })),
  CompareFacesCommand: jest.fn((params) => params),
}));

const mockPrisma: any = {
  photo: { findFirst: jest.fn() },
  user: { update: jest.fn(), findUnique: jest.fn() },
  $transaction: jest.fn((cb: (tx: unknown) => unknown) => cb(mockPrisma)),
};

describe('SoulVerificationService', () => {
  let service: SoulVerificationService;
  let configService: ConfigService;
  let config: Record<string, string>;
  let redis: RedisService;

  // Mock global fetch
  global.fetch = jest.fn(() =>
    Promise.resolve({
      ok: true,
      arrayBuffer: () => Promise.resolve(new ArrayBuffer(100)),
    })
  ) as jest.Mock;

  beforeEach(async () => {
    jest.clearAllMocks();
    redis = createMockRedisService();
    config = {
      AWS_REGION: 'eu-central-1',
      AWS_ACCESS_KEY_ID: 'test-key',
      AWS_SECRET_ACCESS_KEY: 'test-secret',
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SoulVerificationService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: RedisService, useValue: redis },
        RecordStoreService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => config[key]),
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

  // ------------------------------------------------------------------
  // Fail-closed comparison + dev bypass
  // ------------------------------------------------------------------
  describe('compareFaces fail-closed behaviour', () => {
    const selfie = Buffer.from('selfie');
    const url = 'https://cdn/primary.jpg';
    const originalEnv = process.env.NODE_ENV;

    afterEach(() => {
      process.env.NODE_ENV = originalEnv;
    });

    it('never verifies when AWS errors out', async () => {
      mockSend.mockRejectedValue(new Error('CredentialsProviderError'));

      const result = await service.compareFaces(selfie, url);

      expect(result.status).toBe(VerificationStatus.ERROR);
    });

    it('never verifies when the profile photo cannot be fetched', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({ ok: false, status: 404 });

      const result = await service.compareFaces(selfie, url);

      expect(result.status).toBe(VerificationStatus.ERROR);
      expect(mockSend).not.toHaveBeenCalled();
    });

    it('asks to retry with JPEG/PNG when Rekognition cannot read the image format', async () => {
      mockSend.mockRejectedValue({ name: 'InvalidImageFormatException', message: 'bad format' });

      const result = await service.compareFaces(selfie, url);

      expect(result.status).toBe(VerificationStatus.RETRY);
      expect(result.reason).toContain('JPEG or PNG');
    });

    it('ignores the dev flag unless it is exactly true', async () => {
      config.VERIFICATION_DEV_AUTO_APPROVE = 'false';
      mockSend.mockResolvedValue({ FaceMatches: [] });

      const result = await service.compareFaces(selfie, url);

      expect(result.status).toBe(VerificationStatus.FAILED);
      expect(mockSend).toHaveBeenCalled();
    });

    it('approves without touching AWS or the photo when VERIFICATION_DEV_AUTO_APPROVE=true', async () => {
      config.VERIFICATION_DEV_AUTO_APPROVE = 'true';
      process.env.NODE_ENV = 'development';

      const result = await service.compareFaces(selfie, url);

      expect(result.status).toBe(VerificationStatus.VERIFIED);
      expect(mockSend).not.toHaveBeenCalled();
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it('ignores VERIFICATION_DEV_AUTO_APPROVE=true in production and still compares', async () => {
      config.VERIFICATION_DEV_AUTO_APPROVE = 'true';
      process.env.NODE_ENV = 'production';
      mockSend.mockResolvedValue({ FaceMatches: [] });

      const result = await service.compareFaces(selfie, url);

      expect(result.status).toBe(VerificationStatus.FAILED);
      expect(mockSend).toHaveBeenCalled();
    });

    it('uses the default AWS credential chain when no keys are configured', async () => {
      const { RekognitionClient } = jest.requireMock('@aws-sdk/client-rekognition');
      RekognitionClient.mockClear();
      config = { AWS_REGION: 'eu-central-1' };

      const module = await Test.createTestingModule({
        providers: [
          SoulVerificationService,
          { provide: PrismaService, useValue: mockPrisma },
          { provide: RedisService, useValue: redis },
          RecordStoreService,
          { provide: ConfigService, useValue: { get: (k: string) => config[k] } },
        ],
      }).compile();
      module.get(SoulVerificationService);

      expect(RekognitionClient).toHaveBeenCalledWith({ region: 'eu-central-1' });
    });
  });

  // ------------------------------------------------------------------
  // submitSelfie: ownership, real primary photo, persistence
  // ------------------------------------------------------------------
  describe('submitSelfie', () => {
    const USER = 'user-1';
    const selfie = Buffer.from('selfie');
    const LEAD_ID = 'photo-lead';
    const PRIMARY_URL = 'https://cdn/photos/user-1/photo-lead-0123456789abcdef.jpg';
    const match = () =>
      mockSend.mockResolvedValue({ FaceMatches: [{ Similarity: 97, Face: { Confidence: 99 } }] });

    beforeEach(() => {
      mockPrisma.photo.findFirst.mockResolvedValue({ id: LEAD_ID, url: PRIMARY_URL });
      mockPrisma.user.update.mockResolvedValue({});
    });

    it('persists photoVerified bound to the compared photo (and not soulIdVerified) only after a positive match', async () => {
      match();
      const request = await service.createVerificationRequest(USER);

      const outcome = await service.submitSelfie(USER, request.id, selfie);

      expect(outcome).toMatchObject({
        id: request.id,
        status: VerificationStatus.VERIFIED,
        verified: true,
      });
      expect(mockPrisma.user.update).toHaveBeenCalledWith({
        where: { id: USER },
        data: { photoVerified: true, photoVerifiedPhotoId: LEAD_ID },
      });
      expect((await service.getVerificationStatus(request.id))?.status).toBe(
        VerificationStatus.VERIFIED
      );
    });

    describe('(b) the lead photo changes while the comparison runs', () => {
      /** First lookup (before the comparison) sees the compared photo; the one inside the write transaction sees `later`. */
      const leadChangesDuringComparison = (later: { id: string; url: string } | null) => {
        mockPrisma.photo.findFirst.mockReset();
        mockPrisma.photo.findFirst
          .mockResolvedValueOnce({ id: LEAD_ID, url: PRIMARY_URL })
          .mockResolvedValue(later);
      };

      it('does not verify when a stolen photo was made primary meanwhile', async () => {
        match();
        leadChangesDuringComparison({ id: 'stolen', url: 'https://cdn/photos/user-1/stolen.jpg' });
        const request = await service.createVerificationRequest(USER);

        const outcome = await service.submitSelfie(USER, request.id, selfie);

        expect(outcome.verified).toBe(false);
        expect(outcome.status).not.toBe(VerificationStatus.VERIFIED);
        expect(outcome.reason).toMatch(/primary photo changed/);
        expect(mockPrisma.user.update).not.toHaveBeenCalled();
      });

      it('does not verify when the compared photo was deleted meanwhile', async () => {
        match();
        leadChangesDuringComparison(null);
        const request = await service.createVerificationRequest(USER);

        const outcome = await service.submitSelfie(USER, request.id, selfie);

        expect(outcome.verified).toBe(false);
        expect(mockPrisma.user.update).not.toHaveBeenCalled();
      });

      it('the request stays usable (RETRY) so the user can simply try again', async () => {
        match();
        leadChangesDuringComparison({ id: 'stolen', url: 'https://cdn/x.jpg' });
        const request = await service.createVerificationRequest(USER);

        await service.submitSelfie(USER, request.id, selfie);

        expect((await service.getVerificationStatus(request.id))?.status).toBe(
          VerificationStatus.RETRY
        );
      });

      it('compares the photo that was lead BEFORE the comparison, not whatever leads later', async () => {
        match();
        leadChangesDuringComparison({ id: 'stolen', url: 'https://cdn/stolen.jpg' });
        const request = await service.createVerificationRequest(USER);

        await service.submitSelfie(USER, request.id, selfie);

        expect(global.fetch).toHaveBeenCalledTimes(1);
        expect(global.fetch).toHaveBeenCalledWith(PRIMARY_URL);
      });

      it('the conditional write happens inside a transaction', async () => {
        match();
        const request = await service.createVerificationRequest(USER);

        await service.submitSelfie(USER, request.id, selfie);

        expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
      });
    });

    describe('Rekognition reads JPEG/PNG only', () => {
      it.each(['heic', 'heif', 'webp'])(
        'a .%s lead photo is refused with 400 before any comparison, and the attempt is not charged',
        async (ext) => {
          mockPrisma.photo.findFirst.mockResolvedValue({
            id: LEAD_ID,
            url: `https://cdn/photos/user-1/photo-lead-0123.${ext}`,
          });
          const request = await service.createVerificationRequest(USER);

          await expect(service.submitSelfie(USER, request.id, selfie)).rejects.toThrow(
            /JPEG or PNG/
          );
          expect(mockSend).not.toHaveBeenCalled();
          expect(global.fetch).not.toHaveBeenCalled();
          expect((await service.getVerificationStatus(request.id))?.attempts).toBe(0);
        }
      );

      it.each(['jpg', 'jpeg', 'png', 'JPG'])('a .%s lead photo is compared', async (ext) => {
        match();
        mockPrisma.photo.findFirst.mockResolvedValue({
          id: LEAD_ID,
          url: `https://cdn/photos/user-1/lead.${ext}`,
        });
        const request = await service.createVerificationRequest(USER);

        await expect(service.submitSelfie(USER, request.id, selfie)).resolves.toMatchObject({
          verified: true,
        });
      });
    });

    describe('attempt cap per request (each comparison costs a Rekognition call)', () => {
      it('allows 3 submissions after ERROR/RETRY, the 4th is refused without calling AWS', async () => {
        mockSend.mockRejectedValue(new Error('aws down')); // -> ERROR, request stays submittable
        const request = await service.createVerificationRequest(USER);

        for (let i = 0; i < 3; i++) {
          await expect(service.submitSelfie(USER, request.id, selfie)).resolves.toMatchObject({
            status: VerificationStatus.ERROR,
          });
        }
        mockSend.mockClear();

        await expect(service.submitSelfie(USER, request.id, selfie)).rejects.toThrow(
          /Too many attempts/
        );
        expect(mockSend).not.toHaveBeenCalled();
      });

      it('parallel uploads cannot exceed the cap', async () => {
        mockSend.mockImplementation(
          () => new Promise((_, reject) => setImmediate(() => reject(new Error('aws down'))))
        );
        const request = await service.createVerificationRequest(USER);

        const results = await Promise.allSettled(
          Array.from({ length: 10 }, () => service.submitSelfie(USER, request.id, selfie))
        );

        expect(mockSend).toHaveBeenCalledTimes(3);
        expect(results.filter((r) => r.status === 'rejected')).toHaveLength(7);
      });

      it('an attempt that never reached the comparison (no profile photo) is not charged', async () => {
        mockPrisma.photo.findFirst.mockResolvedValue(null);
        const request = await service.createVerificationRequest(USER);

        for (let i = 0; i < 5; i++) {
          await expect(service.submitSelfie(USER, request.id, selfie)).rejects.toThrow(
            /profile photo/
          );
        }
        expect((await service.getVerificationStatus(request.id))?.attempts).toBe(0);
      });
    });

    it('compares against the real primary photo of the logged-in user, not a placeholder', async () => {
      match();
      const request = await service.createVerificationRequest(USER);

      await service.submitSelfie(USER, request.id, selfie);

      expect(mockPrisma.photo.findFirst).toHaveBeenCalledWith({
        where: { profile: { userId: USER } },
        orderBy: [{ isPrimary: 'desc' }, { order: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
        select: { id: true, url: true },
      });
      // the stored final (immutable) URL, never a staging key
      expect(global.fetch).toHaveBeenCalledWith(PRIMARY_URL);
    });

    it.each([
      [
        'faces do not match',
        () => mockSend.mockResolvedValue({ FaceMatches: [] }),
        VerificationStatus.FAILED,
      ],
      [
        'similarity is too low',
        () => mockSend.mockResolvedValue({ FaceMatches: [{ Similarity: 50 }] }),
        VerificationStatus.FAILED,
      ],
      ['AWS fails', () => mockSend.mockRejectedValue(new Error('down')), VerificationStatus.ERROR],
      [
        'no face is found',
        () =>
          mockSend.mockRejectedValue({
            name: 'InvalidParameterException',
            message: 'No face detected',
          }),
        VerificationStatus.RETRY,
      ],
    ])('does not persist anything when %s', async (_label, arrange, status) => {
      arrange();
      const request = await service.createVerificationRequest(USER);

      const outcome = await service.submitSelfie(USER, request.id, selfie);

      expect(outcome.verified).toBe(false);
      expect(outcome.status).toBe(status);
      expect(mockPrisma.user.update).not.toHaveBeenCalled();
    });

    it('does not report verified if saving to the database fails', async () => {
      match();
      mockPrisma.user.update.mockRejectedValue(new Error('db down'));
      const request = await service.createVerificationRequest(USER);

      await expect(service.submitSelfie(USER, request.id, selfie)).rejects.toThrow('db down');
      expect((await service.getVerificationStatus(request.id))?.status).toBe(
        VerificationStatus.PENDING
      );
    });

    it('refuses someone elses request id like an unknown one', async () => {
      const request = await service.createVerificationRequest('someone-else');

      await expect(service.submitSelfie(USER, request.id, selfie)).rejects.toThrow(
        BadRequestException
      );
      await expect(service.submitSelfie(USER, 'unknown', selfie)).rejects.toThrow(
        BadRequestException
      );
      expect(mockSend).not.toHaveBeenCalled();
      expect(mockPrisma.user.update).not.toHaveBeenCalled();
    });

    it('refuses an expired request (and says so, instead of "invalid")', async () => {
      jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] });
      try {
        const request = await service.createVerificationRequest(USER);
        jest.advanceTimersByTime(15 * 60 * 1000 + 1);

        await expect(service.submitSelfie(USER, request.id, selfie)).rejects.toThrow(/expired/);
        expect(mockSend).not.toHaveBeenCalled();
        expect((await service.getVerificationStatus(request.id))?.status).toBe(
          VerificationStatus.EXPIRED
        );
      } finally {
        jest.useRealTimers();
      }
    });

    it('the expiry is also enforced inside the atomic reservation (a request that expired after the read)', async () => {
      jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] });
      try {
        const request = await service.createVerificationRequest(USER);
        const open = await service.getVerificationStatus(request.id);
        jest.advanceTimersByTime(15 * 60 * 1000 + 1);
        // the read still saw an open request; the reservation must not
        jest.spyOn(service, 'getVerificationStatus').mockResolvedValueOnce(open);

        await expect(service.submitSelfie(USER, request.id, selfie)).rejects.toThrow(/expired/);

        expect(mockSend).not.toHaveBeenCalled();
        expect((await service.getVerificationStatus(request.id))?.attempts).toBe(0);
      } finally {
        jest.useRealTimers();
      }
    });

    it('forgets the request entirely once its retention after expiry has passed', async () => {
      jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] });
      try {
        const request = await service.createVerificationRequest(USER);
        jest.advanceTimersByTime(30 * 60 * 1000 + 1);

        await expect(service.getVerificationStatus(request.id)).resolves.toBeNull();
        await expect(service.submitSelfie(USER, request.id, selfie)).rejects.toThrow(
          /Invalid verification request/
        );
      } finally {
        jest.useRealTimers();
      }
    });

    it('refuses a request that is already used (verified or failed), allows retry after ERROR/RETRY', async () => {
      const verified = await service.createVerificationRequest(USER);
      await service.updateVerificationStatus(verified.id, VerificationStatus.VERIFIED);
      const failed = await service.createVerificationRequest(USER);
      await service.updateVerificationStatus(failed.id, VerificationStatus.FAILED);
      const errored = await service.createVerificationRequest(USER);
      await service.updateVerificationStatus(errored.id, VerificationStatus.ERROR);
      match();

      await expect(service.submitSelfie(USER, verified.id, selfie)).rejects.toThrow(
        BadRequestException
      );
      await expect(service.submitSelfie(USER, failed.id, selfie)).rejects.toThrow(
        BadRequestException
      );
      await expect(service.submitSelfie(USER, errored.id, selfie)).resolves.toMatchObject({
        verified: true,
      });
    });

    it('asks for a profile photo first when the user has none, without calling AWS', async () => {
      mockPrisma.photo.findFirst.mockResolvedValue(null);
      const request = await service.createVerificationRequest(USER);

      await expect(service.submitSelfie(USER, request.id, selfie)).rejects.toThrow(/profile photo/);
      expect(mockSend).not.toHaveBeenCalled();
      // and the request stays usable
      expect((await service.getVerificationStatus(request.id))?.status).toBe(
        VerificationStatus.PENDING
      );
    });
  });

  // ------------------------------------------------------------------
  // Several API instances (T-012): requests live in Redis, not in the process
  // ------------------------------------------------------------------
  describe('with two instances on one Redis', () => {
    const USER = 'user-1';
    const selfie = Buffer.from('selfie');
    const PRIMARY_URL = 'https://cdn/photos/user-1/photo-lead-0123456789abcdef.jpg';
    const buildInstance = (redisService: RedisService) =>
      new SoulVerificationService(
        { get: (key: string) => config[key] } as any,
        mockPrisma,
        new RecordStoreService(redisService)
      );
    let instanceA: SoulVerificationService;
    let instanceB: SoulVerificationService;

    beforeEach(() => {
      const redisA = createMockRedisService();
      instanceA = buildInstance(redisA);
      instanceB = buildInstance(connectSecondInstance(redisA));
      mockPrisma.photo.findFirst.mockResolvedValue({ id: 'photo-lead', url: PRIMARY_URL });
      mockPrisma.user.update.mockResolvedValue({});
    });

    it('a request created on instance A is read and submitted on instance B', async () => {
      mockSend.mockResolvedValue({ FaceMatches: [{ Similarity: 97, Face: { Confidence: 99 } }] });
      const request = await instanceA.createVerificationRequest(USER);

      await expect(instanceB.getVerificationStatus(request.id)).resolves.toMatchObject({
        id: request.id,
        userId: USER,
        status: VerificationStatus.PENDING,
        attempts: 0,
        expiresAt: request.expiresAt,
        createdAt: request.createdAt,
      });
      await expect(instanceB.submitSelfie(USER, request.id, selfie)).resolves.toMatchObject({
        verified: true,
      });
      // and instance A sees the new status
      expect((await instanceA.getVerificationStatus(request.id))?.status).toBe(
        VerificationStatus.VERIFIED
      );
    });

    it('a used request (verified on B) cannot be submitted again on A', async () => {
      mockSend.mockResolvedValue({ FaceMatches: [{ Similarity: 97, Face: { Confidence: 99 } }] });
      const request = await instanceA.createVerificationRequest(USER);
      await instanceB.submitSelfie(USER, request.id, selfie);
      mockSend.mockClear();

      await expect(instanceA.submitSelfie(USER, request.id, selfie)).rejects.toThrow(
        /already used/
      );
      expect(mockSend).not.toHaveBeenCalled();
    });

    it('the per-request cap is shared: 10 parallel uploads over BOTH instances reach Rekognition 3 times', async () => {
      mockSend.mockImplementation(
        () => new Promise((_, reject) => setImmediate(() => reject(new Error('aws down'))))
      );
      const request = await instanceA.createVerificationRequest(USER);

      const results = await Promise.allSettled(
        Array.from({ length: 10 }, (_, i) =>
          (i % 2 === 0 ? instanceA : instanceB).submitSelfie(USER, request.id, selfie)
        )
      );

      expect(mockSend).toHaveBeenCalledTimes(3);
      expect(results.filter((r) => r.status === 'rejected')).toHaveLength(7);
      expect((await instanceB.getVerificationStatus(request.id))?.attempts).toBe(3);
    });

    it('another user cannot use the request from either instance, and costs the owner no attempt', async () => {
      const request = await instanceA.createVerificationRequest('someone-else');

      for (const instance of [instanceA, instanceB]) {
        await expect(instance.submitSelfie(USER, request.id, selfie)).rejects.toThrow(
          /Invalid verification request/
        );
      }
      expect(mockSend).not.toHaveBeenCalled();
      expect((await instanceA.getVerificationStatus(request.id))?.attempts).toBe(0);
    });

    it('an attempt refunded on one instance (no profile photo) is available on the other', async () => {
      mockPrisma.photo.findFirst.mockResolvedValue(null);
      const request = await instanceA.createVerificationRequest(USER);

      for (let i = 0; i < 5; i++) {
        await expect(instanceB.submitSelfie(USER, request.id, selfie)).rejects.toThrow(
          /profile photo/
        );
      }

      expect((await instanceA.getVerificationStatus(request.id))?.attempts).toBe(0);
    });

    it('the request is stored with a TTL in Redis (no state left in the process)', async () => {
      const request = await instanceA.createVerificationRequest(USER);

      const client = (instanceA as any).records.redis.getClient();
      const key = `selfie:request:${request.id}`;
      expect(await client.hgetall(key)).toMatchObject({
        userId: USER,
        status: 'pending',
        attempts: '0',
      });
      const ttlMs = await client.pttl(key);
      expect(ttlMs).toBeGreaterThan(15 * 60 * 1000);
      expect(ttlMs).toBeLessThanOrEqual(30 * 60 * 1000);
    });

    it('updating the status of an unknown request creates nothing', async () => {
      await instanceA.updateVerificationStatus('ghost', VerificationStatus.VERIFIED);

      await expect(instanceB.getVerificationStatus('ghost')).resolves.toBeNull();
    });

    it('still works on a single instance without Redis (in-process fallback)', async () => {
      mockSend.mockResolvedValue({ FaceMatches: [{ Similarity: 97, Face: { Confidence: 99 } }] });
      const local = buildInstance(createDisconnectedRedisService());
      const request = await local.createVerificationRequest(USER);

      await expect(local.submitSelfie(USER, request.id, selfie)).resolves.toMatchObject({
        verified: true,
      });
      await expect(local.submitSelfie(USER, request.id, selfie)).rejects.toThrow(/already used/);
    });
  });

  describe('getUserVerificationState', () => {
    const storedUser = {
      id: 'user-1',
      photoVerified: true,
      photoVerifiedPhotoId: 'photo-lead',
      soulIdVerified: true,
      phoneVerified: false,
    };

    it('reads the real state from the database', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(storedUser);
      mockPrisma.photo.findFirst.mockResolvedValue({ id: 'photo-lead', url: 'u' });

      await expect(service.getUserVerificationState('user-1')).resolves.toEqual({
        photoVerified: true,
        soulIdVerified: true,
        phoneVerified: false,
      });
      expect(mockPrisma.user.findUnique).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        select: {
          id: true,
          photoVerified: true,
          photoVerifiedPhotoId: true,
          soulIdVerified: true,
          phoneVerified: true,
        },
      });
    });

    it('photoVerified is derived: a stored flag for a photo that no longer leads reads as false', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(storedUser);
      mockPrisma.photo.findFirst.mockResolvedValue({ id: 'stolen', url: 'u' });

      await expect(service.getUserVerificationState('user-1')).resolves.toMatchObject({
        photoVerified: false,
        soulIdVerified: true,
      });
    });

    it('a pre-migration row (flag set, no verified photo id) reads as false', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ ...storedUser, photoVerifiedPhotoId: null });
      mockPrisma.photo.findFirst.mockResolvedValue({ id: 'photo-lead', url: 'u' });

      await expect(service.getUserVerificationState('user-1')).resolves.toMatchObject({
        photoVerified: false,
      });
    });

    it('is all false for an unknown user', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);

      await expect(service.getUserVerificationState('ghost')).resolves.toEqual({
        photoVerified: false,
        soulIdVerified: false,
        phoneVerified: false,
      });
    });
  });
});
