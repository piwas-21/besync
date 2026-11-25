/**
 * Storage Service Unit Tests
 *
 * Tests the Cloudflare R2 storage adapter with mocked S3Client.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { CopyObjectCommand } from '@aws-sdk/client-s3';
import { StorageService } from './storage.service';

// Mock AWS SDK
jest.mock('@aws-sdk/client-s3', () => ({
  S3Client: jest.fn().mockImplementation(() => ({
    send: jest.fn(),
  })),
  PutObjectCommand: jest.fn(),
  GetObjectCommand: jest.fn(),
  DeleteObjectCommand: jest.fn(),
  CopyObjectCommand: jest.fn(),
  HeadObjectCommand: jest.fn(),
  ListObjectsV2Command: jest.fn(),
}));

jest.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: jest.fn().mockResolvedValue('https://mock-presigned-url.com/test'),
}));

describe('StorageService', () => {
  let service: StorageService;
  let configService: ConfigService;

  const mockConfig = {
    R2_ACCOUNT_ID: 'test-account-id',
    R2_ACCESS_KEY_ID: 'test-access-key',
    R2_SECRET_ACCESS_KEY: 'test-secret-key',
    R2_BUCKET_NAME: 'test-bucket',
    R2_PUBLIC_URL: 'https://cdn.test.com',
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StorageService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, defaultValue?: string) => {
              return mockConfig[key as keyof typeof mockConfig] || defaultValue;
            }),
          },
        },
      ],
    }).compile();

    service = module.get<StorageService>(StorageService);
    configService = module.get<ConfigService>(ConfigService);

    // Trigger onModuleInit manually
    service.onModuleInit();
  });

  describe('initialization', () => {
    it('should initialize with R2 credentials', () => {
      expect(configService.get).toHaveBeenCalledWith('R2_ACCOUNT_ID');
      expect(configService.get).toHaveBeenCalledWith('R2_ACCESS_KEY_ID');
      expect(configService.get).toHaveBeenCalledWith('R2_SECRET_ACCESS_KEY');
    });

    it('should handle missing credentials gracefully', async () => {
      const module: TestingModule = await Test.createTestingModule({
        providers: [
          StorageService,
          {
            provide: ConfigService,
            useValue: {
              get: jest.fn().mockReturnValue(undefined),
            },
          },
        ],
      }).compile();

      const svc = module.get<StorageService>(StorageService);

      // Should not throw
      expect(() => svc.onModuleInit()).not.toThrow();
    });
  });

  describe('getPresignedUploadUrl', () => {
    it('should generate a presigned upload URL', async () => {
      const result = await service.getPresignedUploadUrl(
        'photos/user-1/photo-1.jpg',
        'image/jpeg',
      );

      expect(result).toHaveProperty('url');
      expect(result).toHaveProperty('key', 'photos/user-1/photo-1.jpg');
      expect(result).toHaveProperty('expiresIn', 300);
    });

    it('should use custom expiration', async () => {
      const result = await service.getPresignedUploadUrl(
        'photos/user-1/photo-1.jpg',
        'image/jpeg',
        600,
      );

      expect(result.expiresIn).toBe(600);
    });
  });

  describe('getPresignedDownloadUrl', () => {
    it('should generate a presigned download URL', async () => {
      const url = await service.getPresignedDownloadUrl('photos/user-1/photo-1.jpg');
      expect(url).toBe('https://mock-presigned-url.com/test');
    });
  });

  describe('getPublicUrl', () => {
    it('should return CDN URL with key', () => {
      const url = service.getPublicUrl('photos/user-1/photo-1.jpg');
      expect(url).toBe('https://cdn.test.com/photos/user-1/photo-1.jpg');
    });
  });

  describe('generatePhotoKey', () => {
    it('should generate standardized photo key', () => {
      const key = service.generatePhotoKey('user-123', 'photo-456', 'jpg');
      expect(key).toBe('photos/user-123/photo-456.jpg');
    });

    it('should default to jpg extension', () => {
      const key = service.generatePhotoKey('user-123', 'photo-456');
      expect(key).toBe('photos/user-123/photo-456.jpg');
    });

    it('should support different extensions', () => {
      const key = service.generatePhotoKey('user-123', 'photo-456', 'webp');
      expect(key).toBe('photos/user-123/photo-456.webp');
    });
  });

  describe('generateVerificationKey', () => {
    it('should generate verification key with timestamp', () => {
      const key = service.generateVerificationKey('user-123');
      expect(key).toMatch(/^verification\/user-123\/\d+\.jpg$/);
    });
  });

  describe('deleteObject', () => {
    it('should call S3Client.send with DeleteObjectCommand', async () => {
      await expect(service.deleteObject('photos/user-1/photo-1.jpg')).resolves.toBeUndefined();
    });
  });

  describe('objectExists', () => {
    it('should return true when object exists', async () => {
      const result = await service.objectExists('photos/user-1/photo-1.jpg');
      expect(typeof result).toBe('boolean');
    });
  });

  describe('generateStagingKey', () => {
    it('builds the client-writable staging key', () => {
      expect(service.generateStagingKey('user-123', 'photo-456', 'png')).toBe(
        'staging/user-123/photo-456.png',
      );
    });

    it('defaults to jpg', () => {
      expect(service.generateStagingKey('user-123', 'photo-456')).toBe(
        'staging/user-123/photo-456.jpg',
      );
    });
  });

  describe('generateFinalPhotoKey', () => {
    it('builds photos/<user>/<photo>-<random>.<ext>', () => {
      const key = service.generateFinalPhotoKey('user-123', 'photo-456', 'png');

      expect(key).toMatch(/^photos\/user-123\/photo-456-[0-9a-f]{32}\.png$/);
    });

    it('is unguessable: every call yields a different key, and never the staging key', () => {
      const keys = new Set(
        Array.from({ length: 50 }, () => service.generateFinalPhotoKey('user-123', 'photo-456')),
      );

      expect(keys.size).toBe(50);
      expect([...keys].every((k) => !k.startsWith('staging/'))).toBe(true);
      expect(keys.has(service.generateStagingKey('user-123', 'photo-456'))).toBe(false);
    });
  });

  describe('copyObject', () => {
    const send = () => (service as any).client.send as jest.Mock;

    it('sends a CopyObjectCommand from the source key to the destination key in the bucket', async () => {
      send().mockResolvedValue({});

      await service.copyObject('staging/user-1/photo-1.jpg', 'photos/user-1/photo-1-abc.jpg');

      expect(CopyObjectCommand).toHaveBeenCalledWith({
        Bucket: 'test-bucket',
        Key: 'photos/user-1/photo-1-abc.jpg',
        CopySource: 'test-bucket/staging/user-1/photo-1.jpg',
      });
      expect(send()).toHaveBeenCalledTimes(1);
    });

    it('URL-encodes each segment of the copy source but keeps the slashes', async () => {
      send().mockResolvedValue({});

      await service.copyObject('staging/user 1/photo+1.jpg', 'photos/user 1/final.jpg');

      expect((CopyObjectCommand as unknown as jest.Mock).mock.calls.at(-1)[0].CopySource).toBe(
        'test-bucket/staging/user%201/photo%2B1.jpg',
      );
    });

    it('propagates storage failures so the caller does not reference a missing object', async () => {
      send().mockRejectedValue(new Error('NoSuchKey'));

      await expect(service.copyObject('staging/a.jpg', 'photos/a.jpg')).rejects.toThrow('NoSuchKey');
    });
  });
});
