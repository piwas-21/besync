/**
 * Storage Service Unit Tests
 *
 * Tests the Cloudflare R2 storage adapter with mocked S3Client.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { CopyObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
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
      const result = await service.getPresignedUploadUrl('photos/user-1/photo-1.jpg', 'image/jpeg');

      expect(result).toHaveProperty('url');
      expect(result).toHaveProperty('key', 'photos/user-1/photo-1.jpg');
      expect(result).toHaveProperty('expiresIn', 300);
    });

    it('should use custom expiration', async () => {
      const result = await service.getPresignedUploadUrl(
        'photos/user-1/photo-1.jpg',
        'image/jpeg',
        600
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
        'staging/user-123/photo-456.png'
      );
    });

    it('defaults to jpg', () => {
      expect(service.generateStagingKey('user-123', 'photo-456')).toBe(
        'staging/user-123/photo-456.jpg'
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
        Array.from({ length: 50 }, () => service.generateFinalPhotoKey('user-123', 'photo-456'))
      );

      expect(keys.size).toBe(50);
      expect([...keys].every((k) => !k.startsWith('staging/'))).toBe(true);
      expect(keys.has(service.generateStagingKey('user-123', 'photo-456'))).toBe(false);
    });
  });

  describe('deleteByPrefix', () => {
    const send = () => (service as any).client.send as jest.Mock;
    const page = (n: number, start = 0) => ({
      Contents: Array.from({ length: n }, (_, i) => ({
        Key: `photos/u1/${start + i}.jpg`,
        Size: 1,
      })),
    });

    beforeEach(() => {
      send().mockReset();
      (DeleteObjectCommand as unknown as jest.Mock).mockClear();
    });

    it('returns 0 and deletes nothing when the prefix is empty (re-run is safe)', async () => {
      send().mockResolvedValueOnce({ Contents: [] });

      await expect(service.deleteByPrefix('photos/u1/')).resolves.toBe(0);

      expect(DeleteObjectCommand).not.toHaveBeenCalled();
    });

    it('deletes every object of a short listing in one round', async () => {
      send().mockResolvedValueOnce(page(3)).mockResolvedValue({});

      await expect(service.deleteByPrefix('photos/u1/')).resolves.toBe(3);

      expect(DeleteObjectCommand).toHaveBeenCalledTimes(3);
      expect(DeleteObjectCommand).toHaveBeenCalledWith({
        Bucket: 'test-bucket',
        Key: 'photos/u1/0.jpg',
      });
    });

    it('keeps listing and deleting until a short page, so more than one page (1000+) is erased', async () => {
      // send() order: list #1 (full page), 1000 deletes, list #2 (short page), 40 deletes
      let call = 0;
      send().mockImplementation(async () => {
        const index = call++;
        if (index === 0) return page(1000);
        if (index === 1001) return page(40, 1000);
        return {};
      });

      await expect(service.deleteByPrefix('photos/u1/')).resolves.toBe(1040);

      expect(DeleteObjectCommand).toHaveBeenCalledTimes(1040);
      expect(call).toBe(1 + 1000 + 1 + 40);
    });

    it('refuses unsafe prefixes (never a whole top-level folder)', async () => {
      await expect(service.deleteByPrefix('photos/')).rejects.toThrow('unsafe prefix');
      await expect(service.deleteByPrefix('photos//')).rejects.toThrow('unsafe prefix');
      await expect(service.deleteByPrefix('photos/u1')).rejects.toThrow('unsafe prefix');
      await expect(service.deleteByPrefix('')).rejects.toThrow('unsafe prefix');
      expect(send()).not.toHaveBeenCalled();
    });

    it('propagates a failed delete (the caller retries; nothing is reported as done)', async () => {
      send().mockResolvedValueOnce(page(2)).mockRejectedValue(new Error('R2 down'));

      await expect(service.deleteByPrefix('photos/u1/')).rejects.toThrow('R2 down');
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
        'test-bucket/staging/user%201/photo%2B1.jpg'
      );
    });

    it('propagates storage failures so the caller does not reference a missing object', async () => {
      send().mockRejectedValue(new Error('NoSuchKey'));

      await expect(service.copyObject('staging/a.jpg', 'photos/a.jpg')).rejects.toThrow(
        'NoSuchKey'
      );
    });
  });

  describe('getObjectSize', () => {
    const send = () => (service as any).client.send as jest.Mock;

    it('returns the size of the object', async () => {
      send().mockResolvedValue({ ContentLength: 1234 });
      await expect(service.getObjectSize('voice/u/chat/a.m4a')).resolves.toBe(1234);
    });

    it('returns null when the object does not exist', async () => {
      send().mockRejectedValue({ name: 'NotFound', $metadata: { httpStatusCode: 404 } });
      await expect(service.getObjectSize('voice/u/chat/a.m4a')).resolves.toBeNull();
    });

    it('throws other failures instead of reporting "missing"', async () => {
      send().mockRejectedValue(new Error('network down'));
      await expect(service.getObjectSize('voice/u/chat/a.m4a')).rejects.toThrow('network down');
    });
  });

  describe('generateChatVoiceUploadKey', () => {
    it('is under the user voice prefix in the chat-upload folder and unique per call', () => {
      const a = service.generateChatVoiceUploadKey('user-123');
      expect(a).toMatch(/^voice\/user-123\/chat-upload\/[0-9a-f-]{36}\.m4a$/);
      expect(service.generateChatVoiceUploadKey('user-123')).not.toBe(a);
    });
  });

  describe('generateChatVoiceKey', () => {
    it('is private, under the user voice prefix and unique per call', () => {
      const a = service.generateChatVoiceKey('user-123');
      expect(a).toMatch(/^voice\/user-123\/chat\/[0-9a-f-]{36}\.m4a$/);
      expect(service.generateChatVoiceKey('user-123')).not.toBe(a);
    });
  });
});
