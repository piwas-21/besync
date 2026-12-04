/**
 * Photo Service Unit Tests
 *
 * Photo upload orchestration with mocked dependencies: staged -> immutable
 * uploads, the "profile always has a lead photo" invariant, and clearing the
 * selfie verification when the lead photo changes.
 */

import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PhotoService } from './photo.service';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { StorageService } from '../../../common/storage';

import { asPromise } from '../../../common/async/as-promise';
const PHOTO_ID = '11111111-1111-4111-8111-111111111111';
const STAGING_KEY = 'staging/user-123/' + PHOTO_ID + '.jpg';
const FINAL_KEY = 'photos/user-123/' + PHOTO_ID + '-abcdef0123456789.jpg';
const FINAL_URL = 'https://cdn.test.com/' + FINAL_KEY;

/** Prisma's "record to update/delete does not exist" error (a concurrent delete won). */
const prismaRecordNotFound = () =>
  Object.assign(new Error('Record to update not found.'), { code: 'P2025' });

describe('PhotoService', () => {
  let service: PhotoService;
  let prisma: any;
  let storage: any;

  const mockUserId = 'user-123';
  const mockProfileId = 'profile-456';
  const mockProfile = {
    id: mockProfileId,
    userId: mockUserId,
    photos: [],
  };

  const photo = (id: string, extra: Record<string, unknown> = {}) => ({
    id,
    profileId: mockProfileId,
    url: `https://cdn.test.com/photos/user-123/${id}.jpg`,
    isPrimary: false,
    isLive: false,
    order: 0,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    ...extra,
  });

  beforeEach(async () => {
    const mockPrisma: any = {
      user: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      profile: {
        findUnique: jest.fn(),
      },
      photo: {
        create: jest.fn(),
        count: jest.fn().mockResolvedValue(0),
        findUnique: jest.fn().mockResolvedValue(null),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        delete: jest.fn(),
        deleteMany: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
    };
    mockPrisma.$queryRaw = jest.fn().mockResolvedValue([]);
    // Interactive form gets the client; the batch form gets its operations (run in array order).
    mockPrisma.$transaction = jest.fn((arg: unknown) =>
      Array.isArray(arg) ? Promise.all(arg) : (arg as (tx: unknown) => unknown)(mockPrisma)
    );

    const mockStorage = {
      generateStagingKey: jest.fn().mockReturnValue(STAGING_KEY),
      generateFinalPhotoKey: jest.fn().mockReturnValue(FINAL_KEY),
      getPresignedUploadUrl: jest.fn().mockResolvedValue({
        url: 'https://presigned-url.com',
        key: STAGING_KEY,
        expiresIn: 300,
      }),
      getPublicUrl: jest.fn((key: string) => `https://cdn.test.com/${key}`),
      objectExists: jest.fn().mockResolvedValue(true),
      copyObject: jest.fn().mockResolvedValue(undefined),
      deleteObject: jest.fn().mockResolvedValue(undefined),
      deleteByPrefix: jest.fn().mockResolvedValue(3),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PhotoService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: StorageService, useValue: mockStorage },
      ],
    }).compile();

    service = module.get<PhotoService>(PhotoService);
    prisma = module.get(PrismaService);
    storage = module.get(StorageService);
  });

  const CLEARED = {
    where: { id: mockUserId, photoVerified: true },
    data: { photoVerified: false, photoVerifiedPhotoId: null },
  };

  describe('requestUpload', () => {
    it('should generate a presigned upload URL', async () => {
      prisma.profile.findUnique.mockResolvedValue(mockProfile);

      const result = await service.requestUpload(mockUserId, { contentType: 'image/jpeg' });

      expect(result).toHaveProperty('url');
      expect(result).toHaveProperty('photoId');
      expect(result).toHaveProperty('key');
      expect(result).toHaveProperty('expiresIn');
    });

    it('presigns a STAGING key only: the final photo key is never writable by the client', async () => {
      prisma.profile.findUnique.mockResolvedValue(mockProfile);

      await service.requestUpload(mockUserId, { contentType: 'image/jpeg' });

      expect(storage.generateStagingKey).toHaveBeenCalledWith(
        mockUserId,
        expect.any(String),
        'jpg'
      );
      expect(storage.getPresignedUploadUrl).toHaveBeenCalledTimes(1);
      const [signedKey] = storage.getPresignedUploadUrl.mock.calls[0];
      expect(signedKey).toBe(STAGING_KEY);
      expect(signedKey).not.toMatch(/^photos\//);
      expect(storage.generateFinalPhotoKey).not.toHaveBeenCalled();
    });

    it('should reject unsupported content types', async () => {
      await expect(
        service.requestUpload(mockUserId, { contentType: 'application/pdf' })
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject when profile not found', async () => {
      prisma.profile.findUnique.mockResolvedValue(null);

      await expect(
        service.requestUpload(mockUserId, { contentType: 'image/jpeg' })
      ).rejects.toThrow(NotFoundException);
    });

    it('should reject when max photos reached', async () => {
      prisma.profile.findUnique.mockResolvedValue({
        ...mockProfile,
        photos: Array.from({ length: 6 }, (_, i) => photo(`p${i}`)),
      });

      await expect(
        service.requestUpload(mockUserId, { contentType: 'image/jpeg' })
      ).rejects.toThrow(BadRequestException);
    });

    it('should accept all valid content types', async () => {
      prisma.profile.findUnique.mockResolvedValue(mockProfile);

      for (const contentType of [
        'image/jpeg',
        'image/png',
        'image/webp',
        'image/heic',
        'image/heif',
      ]) {
        await expect(service.requestUpload(mockUserId, { contentType })).resolves.toBeDefined();
      }
    });
  });

  describe('confirmUpload (staging -> immutable final object)', () => {
    /** Profile with these photos; the transactional counts follow the same rows. */
    const withPhotos = (photos: any[]) => {
      prisma.profile.findUnique.mockResolvedValue({ ...mockProfile, photos });
      prisma.photo.count.mockImplementation(({ where }: any) =>
        asPromise(() =>
          where.isPrimary ? photos.filter((p) => p.isPrimary).length : photos.length
        )
      );
    };

    beforeEach(() => {
      withPhotos([]);
      prisma.photo.create.mockImplementation(({ data }: any) =>
        Promise.resolve({ ...photo(data.id), ...data, createdAt: new Date() })
      );
    });

    it('copies the staged upload to a final key, deletes the staging object and stores the final URL', async () => {
      const result = await service.confirmUpload(mockUserId, PHOTO_ID);

      expect(storage.copyObject).toHaveBeenCalledWith(STAGING_KEY, FINAL_KEY);
      expect(storage.deleteObject).toHaveBeenCalledWith(STAGING_KEY);
      // copy happens before the staging object goes away
      expect(storage.copyObject.mock.invocationCallOrder[0]).toBeLessThan(
        storage.deleteObject.mock.invocationCallOrder[0]
      );
      expect(storage.getPublicUrl).toHaveBeenCalledWith(FINAL_KEY);
      expect(prisma.photo.create.mock.calls[0][0].data.url).toBe(FINAL_URL);
      expect(result.url).toBe(FINAL_URL);
    });

    it('never stores the staging URL: the key the client could still PUT to is not referenced', async () => {
      await service.confirmUpload(mockUserId, PHOTO_ID);

      const storedUrl: string = prisma.photo.create.mock.calls[0][0].data.url;
      expect(storedUrl).not.toContain('/staging/');
      expect(storedUrl).not.toContain(STAGING_KEY);
      expect(FINAL_KEY).not.toBe(STAGING_KEY);
    });

    it('asks the storage for a final key that keeps the extension of the staged file', async () => {
      storage.objectExists.mockImplementation((key: string) =>
        asPromise(() => key.endsWith('.png'))
      );
      storage.generateStagingKey.mockImplementation(
        (_u: string, _p: string, ext: string) => `staging/user-123/${PHOTO_ID}.${ext}`
      );

      await service.confirmUpload(mockUserId, PHOTO_ID);

      expect(storage.generateFinalPhotoKey).toHaveBeenCalledWith(mockUserId, PHOTO_ID, 'png');
    });

    it('1a: a retry by the same user returns the existing photo (200), without touching storage', async () => {
      withPhotos([photo(PHOTO_ID, { isPrimary: true })]);

      const result = await service.confirmUpload(mockUserId, PHOTO_ID);

      expect(result.id).toBe(PHOTO_ID);
      expect(storage.copyObject).not.toHaveBeenCalled();
      expect(prisma.photo.create).not.toHaveBeenCalled();
    });

    it('1a: a photo id owned by another user is 404', async () => {
      prisma.photo.findUnique.mockResolvedValue({ profileId: 'someone-else' });

      await expect(service.confirmUpload(mockUserId, PHOTO_ID)).rejects.toThrow(NotFoundException);
      expect(storage.copyObject).not.toHaveBeenCalled();
    });

    it('1b: a P2002 from a concurrent confirm returns the winner photo, never a 500', async () => {
      prisma.photo.create.mockRejectedValue({ code: 'P2002' });
      prisma.photo.findFirst.mockResolvedValue(photo(PHOTO_ID, { isPrimary: true }));

      const result = await service.confirmUpload(mockUserId, PHOTO_ID);

      expect(result.id).toBe(PHOTO_ID);
      expect(storage.deleteObject).toHaveBeenCalledWith(FINAL_KEY);
    });

    it('1b: a P2002 with no visible winner is 409', async () => {
      prisma.photo.create.mockRejectedValue({ code: 'P2002' });
      prisma.photo.findFirst.mockResolvedValue(null);

      await expect(service.confirmUpload(mockUserId, PHOTO_ID)).rejects.toThrow(ConflictException);
    });

    it('1b: NoSuchKey on copy (staging consumed by a concurrent confirm) returns the winner', async () => {
      storage.copyObject.mockRejectedValue(Object.assign(new Error('gone'), { name: 'NoSuchKey' }));
      prisma.photo.findFirst.mockResolvedValue(photo(PHOTO_ID, { isPrimary: true }));

      const result = await service.confirmUpload(mockUserId, PHOTO_ID);

      expect(result.id).toBe(PHOTO_ID);
      expect(prisma.photo.create).not.toHaveBeenCalled();
    });

    it('1b: NoSuchKey on copy without a winner is 404, not 500', async () => {
      storage.copyObject.mockRejectedValue(Object.assign(new Error('gone'), { name: 'NoSuchKey' }));
      prisma.photo.findFirst.mockResolvedValue(null);

      await expect(service.confirmUpload(mockUserId, PHOTO_ID)).rejects.toThrow(NotFoundException);
    });

    it('1b: staging object already gone but the photo exists (concurrent winner) returns it', async () => {
      storage.objectExists.mockResolvedValue(false);
      prisma.photo.findFirst.mockResolvedValue(photo(PHOTO_ID, { isPrimary: true }));

      const result = await service.confirmUpload(mockUserId, PHOTO_ID);

      expect(result.id).toBe(PHOTO_ID);
    });

    it('1c: a 7th photo is refused with 400 before any storage work', async () => {
      withPhotos(
        Array.from({ length: 6 }, (_, i) => photo(`p${i}`, { order: i, isPrimary: i === 0 }))
      );

      await expect(service.confirmUpload(mockUserId, PHOTO_ID)).rejects.toThrow(
        /Maximum 6 photos allowed/
      );
      expect(storage.copyObject).not.toHaveBeenCalled();
    });

    it('1c: the cap is re-checked inside the locked transaction (concurrent uploads) and the copy is removed', async () => {
      prisma.photo.count.mockResolvedValue(6); // another confirm filled the profile meanwhile

      await expect(service.confirmUpload(mockUserId, PHOTO_ID)).rejects.toThrow(
        BadRequestException
      );
      expect(prisma.$queryRaw).toHaveBeenCalled(); // advisory lock taken
      expect(prisma.photo.create).not.toHaveBeenCalled();
      expect(storage.deleteObject).toHaveBeenCalledWith(FINAL_KEY);
    });

    it('1d: primary is decided inside the transaction: a primary created concurrently is not duplicated', async () => {
      // stale snapshot says "no photos", but under the lock a primary already exists
      prisma.photo.count.mockImplementation(({ where }: any) =>
        Promise.resolve(where.isPrimary ? 1 : 1)
      );

      const result = await service.confirmUpload(mockUserId, PHOTO_ID, { isPrimary: false });

      expect(result.isPrimary).toBe(false);
      expect(prisma.photo.updateMany).not.toHaveBeenCalled();
    });

    it('rejects a photo id that is not a UUID', async () => {
      await expect(service.confirmUpload(mockUserId, '../../etc/passwd')).rejects.toThrow(
        BadRequestException
      );
      expect(storage.copyObject).not.toHaveBeenCalled();
    });

    it('should throw if photo not found in storage', async () => {
      storage.objectExists.mockResolvedValue(false);

      await expect(service.confirmUpload(mockUserId, PHOTO_ID)).rejects.toThrow(NotFoundException);
      expect(storage.copyObject).not.toHaveBeenCalled();
    });

    it('still succeeds when the staging object cannot be deleted', async () => {
      storage.deleteObject.mockRejectedValue(new Error('R2 down'));

      await expect(service.confirmUpload(mockUserId, PHOTO_ID)).resolves.toMatchObject({
        url: FINAL_URL,
      });
    });

    it('removes the copied final object when the database write fails', async () => {
      prisma.photo.create.mockRejectedValue(new Error('db down'));

      await expect(service.confirmUpload(mockUserId, PHOTO_ID)).rejects.toThrow('db down');
      expect(storage.deleteObject).toHaveBeenCalledWith(FINAL_KEY);
    });

    it('should create a photo record after upload confirmation', async () => {
      const result = await service.confirmUpload(mockUserId, PHOTO_ID);

      expect(result).toHaveProperty('id', PHOTO_ID);
      expect(result).toHaveProperty('isPrimary', true);
      expect(prisma.photo.create).toHaveBeenCalled();
    });

    describe('every profile with photos has a lead', () => {
      it('the first photo is primary by default', async () => {
        const result = await service.confirmUpload(mockUserId, PHOTO_ID);

        expect(result.isPrimary).toBe(true);
        expect(prisma.user.updateMany).not.toHaveBeenCalled();
      });

      it('the first photo is primary even if the client asks for isPrimary=false', async () => {
        const result = await service.confirmUpload(mockUserId, PHOTO_ID, { isPrimary: false });

        expect(result.isPrimary).toBe(true);
      });

      it('a profile with photos but none flagged (legacy data) gets the new photo as primary', async () => {
        withPhotos([photo('old-1'), photo('old-2', { order: 1 })]);

        const result = await service.confirmUpload(mockUserId, PHOTO_ID, { isPrimary: false });

        expect(result.isPrimary).toBe(true);
        // the lead changed: verification made against the old lead is cleared too
        expect(prisma.user.updateMany).toHaveBeenCalledWith(CLEARED);
      });

      it('an extra photo does not take over while a primary exists, and keeps the verification', async () => {
        withPhotos([photo('p1', { isPrimary: true })]);

        const result = await service.confirmUpload(mockUserId, PHOTO_ID, { isPrimary: false });

        expect(result.isPrimary).toBe(false);
        expect(prisma.photo.updateMany).not.toHaveBeenCalled();
        expect(prisma.user.updateMany).not.toHaveBeenCalled();
      });

      it('an upload that replaces the primary swaps it inside one transaction and clears the verification', async () => {
        withPhotos([photo('p1', { isPrimary: true })]);

        const result = await service.confirmUpload(mockUserId, PHOTO_ID, { isPrimary: true });

        expect(result.isPrimary).toBe(true);
        expect(prisma.user.updateMany).toHaveBeenCalledWith(CLEARED);
        expect(prisma.$transaction).toHaveBeenCalledTimes(1);
        expect(prisma.photo.updateMany).toHaveBeenCalledWith({
          where: { profileId: mockProfileId, isPrimary: true },
          data: { isPrimary: false },
        });
      });
    });
  });

  describe('getUserPhotos', () => {
    it('should return ordered photos for a user', async () => {
      prisma.profile.findUnique.mockResolvedValue({
        ...mockProfile,
        photos: [photo('p1', { isPrimary: true })],
      });

      const result = await service.getUserPhotos(mockUserId);

      expect(result).toHaveLength(1);
      expect(result[0]).toHaveProperty('id', 'p1');
    });

    it('should throw if profile not found', async () => {
      prisma.profile.findUnique.mockResolvedValue(null);

      await expect(service.getUserPhotos(mockUserId)).rejects.toThrow(NotFoundException);
    });
  });

  describe('deletePhoto', () => {
    beforeEach(() => {
      prisma.profile.findUnique.mockResolvedValue({ id: mockProfileId, userId: mockUserId });
    });

    /** findMany is called twice: the profile's photos, then the remaining ones in the transaction. */
    const arrangePhotos = (before: any[], after: any[]) =>
      prisma.photo.findMany.mockResolvedValueOnce(before).mockResolvedValueOnce(after);

    it('should delete from R2 and database', async () => {
      const p1 = photo('p1', { isPrimary: true });
      const p2 = photo('p2', { order: 1 });
      arrangePhotos([p1, p2], [p1]);

      await service.deletePhoto(mockUserId, 'p2');

      expect(storage.deleteObject).toHaveBeenCalled();
      expect(prisma.photo.delete).toHaveBeenCalledWith({ where: { id: 'p2' } });
    });

    it('removes the row inside a transaction that first takes the per-profile advisory lock', async () => {
      const p1 = photo('p1', { isPrimary: true });
      const p2 = photo('p2', { order: 1 });
      arrangePhotos([p1, p2], [p1]);

      await service.deletePhoto(mockUserId, 'p2');

      expect(prisma.$queryRaw.mock.calls[0][1]).toBe(`photos:${mockProfileId}`);
      expect(prisma.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
        prisma.photo.delete.mock.invocationCallOrder[0]
      );
    });

    it('promotes the next photo when the primary is deleted, and clears the verification', async () => {
      const p1 = photo('p1', { isPrimary: true });
      const p2 = photo('p2', { order: 1 });
      arrangePhotos([p1, p2], [p2]);

      await service.deletePhoto(mockUserId, 'p1');

      expect(prisma.photo.update).toHaveBeenCalledWith({
        where: { id: 'p2' },
        data: { isPrimary: true },
      });
      expect(prisma.user.updateMany).toHaveBeenCalledWith(CLEARED);
    });

    it('(a) deleting the LEAD photo when none is flagged primary clears the verification and promotes the next', async () => {
      // legacy profile: nothing flagged, p1 leads by order. A stolen photo (p2)
      // must not inherit the badge when p1 is deleted.
      const p1 = photo('p1', { order: 0 });
      const p2 = photo('p2', { order: 1 });
      arrangePhotos([p1, p2], [p2]);

      await service.deletePhoto(mockUserId, 'p1');

      expect(prisma.user.updateMany).toHaveBeenCalledWith(CLEARED);
      expect(prisma.photo.update).toHaveBeenCalledWith({
        where: { id: 'p2' },
        data: { isPrimary: true },
      });
      // cleared before anything is removed
      expect(prisma.user.updateMany.mock.invocationCallOrder[0]).toBeLessThan(
        prisma.photo.delete.mock.invocationCallOrder[0]
      );
    });

    it('deleting a non-lead photo keeps the verification', async () => {
      const p1 = photo('p1', { isPrimary: true });
      const p2 = photo('p2', { order: 1 });
      arrangePhotos([p1, p2], [p1]);

      await service.deletePhoto(mockUserId, 'p2');

      expect(prisma.user.updateMany).not.toHaveBeenCalled();
    });

    it('restores the invariant for legacy data: no primary after a non-lead delete promotes the first photo', async () => {
      const p1 = photo('p1', { order: 0 });
      const p2 = photo('p2', { order: 1 });
      const p3 = photo('p3', { order: 2 });
      arrangePhotos([p1, p2, p3], [p1, p2]);

      await service.deletePhoto(mockUserId, 'p3');

      expect(prisma.photo.update).toHaveBeenCalledWith({
        where: { id: 'p1' },
        data: { isPrimary: true },
      });
    });

    it('does not promote anything when a primary remains, and closes the order gap', async () => {
      const p1 = photo('p1', { isPrimary: true, order: 0 });
      const p3 = photo('p3', { order: 2 });
      arrangePhotos([p1, photo('p2', { order: 1 }), p3], [p1, p3]);

      await service.deletePhoto(mockUserId, 'p2');

      expect(prisma.photo.update).not.toHaveBeenCalledWith(
        expect.objectContaining({ data: { isPrimary: true } })
      );
      expect(prisma.photo.update).toHaveBeenCalledWith({ where: { id: 'p3' }, data: { order: 1 } });
    });

    it('deleting the only photo leaves nothing to promote', async () => {
      const p1 = photo('p1', { isPrimary: true });
      arrangePhotos([p1], []);

      await service.deletePhoto(mockUserId, 'p1');

      expect(prisma.user.updateMany).toHaveBeenCalledWith(CLEARED);
      expect(prisma.photo.update).not.toHaveBeenCalled();
    });

    it('should throw if photo not found', async () => {
      prisma.photo.findMany.mockResolvedValueOnce([photo('p1', { isPrimary: true })]);

      await expect(service.deletePhoto(mockUserId, 'nonexistent')).rejects.toThrow(
        NotFoundException
      );
    });

    it('404s, not 500, when a concurrent delete removed the photo inside the transaction (P2025)', async () => {
      const p1 = photo('p1', { isPrimary: true });
      const p2 = photo('p2', { order: 1 });
      arrangePhotos([p1, p2], [p1]);
      prisma.photo.delete.mockRejectedValueOnce(prismaRecordNotFound());

      await expect(service.deletePhoto(mockUserId, 'p2')).rejects.toThrow(NotFoundException);
    });

    it('rethrows other transaction errors unchanged (only P2025 maps to 404)', async () => {
      const p1 = photo('p1', { isPrimary: true });
      const p2 = photo('p2', { order: 1 });
      arrangePhotos([p1, p2], [p1]);
      prisma.photo.delete.mockRejectedValueOnce(new Error('connection lost'));

      await expect(service.deletePhoto(mockUserId, 'p2')).rejects.toThrow('connection lost');
    });
  });

  describe('setPrimary', () => {
    beforeEach(() => {
      prisma.profile.findUnique.mockResolvedValue({ id: mockProfileId, userId: mockUserId });
      prisma.photo.update.mockResolvedValue(photo('photo-2', { isPrimary: true, order: 1 }));
    });

    it('should set a photo as primary', async () => {
      prisma.photo.findFirst.mockResolvedValue(photo('photo-2'));

      const result = await service.setPrimary(mockUserId, 'photo-2');

      expect(result.isPrimary).toBe(true);
      expect(prisma.photo.updateMany).toHaveBeenCalledWith({
        where: { profileId: mockProfileId, isPrimary: true },
        data: { isPrimary: false },
      });
    });

    it('takes the per-profile advisory lock inside the transaction, before touching any photo row', async () => {
      prisma.photo.findFirst.mockResolvedValue(photo('photo-2'));

      await service.setPrimary(mockUserId, 'photo-2');

      expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
      expect(String(prisma.$queryRaw.mock.calls[0][0].join(''))).toMatch(/pg_advisory_xact_lock/);
      expect(prisma.$queryRaw.mock.calls[0][1]).toBe(`photos:${mockProfileId}`);
      expect(prisma.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
        prisma.photo.updateMany.mock.invocationCallOrder[0]
      );
    });

    it('404s when the photo vanished between the read and the lock (concurrent delete)', async () => {
      prisma.photo.findFirst.mockResolvedValueOnce(photo('photo-2')).mockResolvedValueOnce(null);

      await expect(service.setPrimary(mockUserId, 'photo-2')).rejects.toThrow(NotFoundException);
      expect(prisma.photo.updateMany).not.toHaveBeenCalled();
    });

    it('swaps the primary inside one transaction', async () => {
      prisma.photo.findFirst.mockResolvedValue(photo('photo-2'));

      await service.setPrimary(mockUserId, 'photo-2');

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    });

    it('a different primary clears the verification, before the swap', async () => {
      prisma.photo.findFirst.mockResolvedValue(photo('photo-2'));

      await service.setPrimary(mockUserId, 'photo-2');

      expect(prisma.user.updateMany).toHaveBeenCalledWith(CLEARED);
      expect(prisma.user.updateMany.mock.invocationCallOrder[0]).toBeLessThan(
        prisma.photo.updateMany.mock.invocationCallOrder[0]
      );
    });

    it('clears only photoVerified/photoVerifiedPhotoId: soulIdVerified (ZKP Soul ID) is never touched', async () => {
      prisma.photo.findFirst.mockResolvedValue(photo('photo-2'));

      await service.setPrimary(mockUserId, 'photo-2');

      const { data } = prisma.user.updateMany.mock.calls[0][0];
      expect(Object.keys(data).sort()).toEqual(['photoVerified', 'photoVerifiedPhotoId']);
    });

    it('setting the photo that is already primary keeps the verification', async () => {
      prisma.photo.findFirst.mockResolvedValue(photo('photo-2', { isPrimary: true }));

      await service.setPrimary(mockUserId, 'photo-2');

      expect(prisma.user.updateMany).not.toHaveBeenCalled();
    });

    it('does not fail when there was nothing to clear', async () => {
      prisma.user.updateMany.mockResolvedValue({ count: 0 });
      prisma.photo.findFirst.mockResolvedValue(photo('photo-2'));

      await expect(service.setPrimary(mockUserId, 'photo-2')).resolves.toMatchObject({
        id: 'photo-2',
      });
    });

    it('404s for a photo of someone else', async () => {
      prisma.photo.findFirst.mockResolvedValue(null);

      await expect(service.setPrimary(mockUserId, 'foreign')).rejects.toThrow(NotFoundException);
      expect(prisma.user.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('reorderPhotos', () => {
    it('should reorder photos by ID array', async () => {
      prisma.profile.findUnique.mockResolvedValue({
        ...mockProfile,
        photos: [photo('p1', { isPrimary: true, order: 0 }), photo('p2', { order: 1 })],
      });
      prisma.photo.update.mockResolvedValue({});

      await service.reorderPhotos(mockUserId, ['p2', 'p1']);

      expect(prisma.photo.update).toHaveBeenCalledTimes(2);
    });

    it('hands Prisma one batch: the profile lock first, then each position in list order', async () => {
      prisma.profile.findUnique.mockResolvedValue({
        ...mockProfile,
        photos: [photo('p1', { isPrimary: true, order: 0 }), photo('p2', { order: 1 })],
      });
      prisma.$queryRaw.mockReturnValueOnce('lock');
      prisma.photo.update.mockImplementation(
        ({ where }: { where: { id: string } }) => `update:${where.id}`
      );

      await service.reorderPhotos(mockUserId, ['p2', 'p1']);

      const batches = prisma.$transaction.mock.calls.filter(([arg]: [unknown]) =>
        Array.isArray(arg)
      );
      expect(batches).toEqual([[['lock', 'update:p2', 'update:p1']]]);
      expect(prisma.$queryRaw.mock.calls[0][1]).toBe(`photos:${mockProfileId}`);
      expect(prisma.photo.update.mock.calls.map(([args]: [unknown]) => args)).toEqual([
        { where: { id: 'p2' }, data: { order: 0 } },
        { where: { id: 'p1' }, data: { order: 1 } },
      ]);
    });

    it('fails the reorder when one position write fails', async () => {
      prisma.profile.findUnique.mockResolvedValue({
        ...mockProfile,
        photos: [photo('p1', { isPrimary: true, order: 0 }), photo('p2', { order: 1 })],
      });
      prisma.photo.update.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('db down'));

      await expect(service.reorderPhotos(mockUserId, ['p2', 'p1'])).rejects.toThrow('db down');
    });

    it('writes the order inside one transaction under the per-profile advisory lock', async () => {
      prisma.profile.findUnique.mockResolvedValue({
        ...mockProfile,
        photos: [photo('p1', { isPrimary: true, order: 0 }), photo('p2', { order: 1 })],
      });
      prisma.photo.update.mockResolvedValue({});

      await service.reorderPhotos(mockUserId, ['p2', 'p1']);

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.$queryRaw.mock.calls[0][1]).toBe(`photos:${mockProfileId}`);
      expect(prisma.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
        prisma.photo.update.mock.invocationCallOrder[0]
      );
    });

    it('should reject IDs not belonging to the profile', async () => {
      prisma.profile.findUnique.mockResolvedValue({ ...mockProfile, photos: [{ id: 'p1' }] });

      await expect(service.reorderPhotos(mockUserId, ['p1', 'foreign-id'])).rejects.toThrow(
        ForbiddenException
      );
    });

    it('404s, not 500, when a concurrent delete removed a photo inside the transaction (P2025)', async () => {
      prisma.profile.findUnique.mockResolvedValue({
        ...mockProfile,
        photos: [photo('p1', { isPrimary: true, order: 0 }), photo('p2', { order: 1 })],
      });
      prisma.photo.update.mockRejectedValueOnce(prismaRecordNotFound());
      const reorder = () => service.reorderPhotos(mockUserId, ['p2', 'p1']);

      await expect(reorder()).rejects.toThrow(NotFoundException);
    });

    it('rethrows other transaction errors unchanged on reorder (only P2025 maps to 404)', async () => {
      prisma.profile.findUnique.mockResolvedValue({
        ...mockProfile,
        photos: [photo('p1', { isPrimary: true, order: 0 }), photo('p2', { order: 1 })],
      });
      prisma.photo.update.mockRejectedValueOnce(new Error('connection lost'));
      const reorder = () => service.reorderPhotos(mockUserId, ['p2', 'p1']);

      await expect(reorder()).rejects.toThrow('connection lost');
    });

    it('keeps the verification while a photo is flagged primary', async () => {
      prisma.profile.findUnique.mockResolvedValue({
        ...mockProfile,
        photos: [photo('p1', { isPrimary: true, order: 0 }), photo('p2', { order: 1 })],
      });
      prisma.photo.update.mockResolvedValue({});

      await service.reorderPhotos(mockUserId, ['p2', 'p1']);

      expect(prisma.user.updateMany).not.toHaveBeenCalled();
    });

    it('without a flagged primary (legacy), a reorder that changes the lead clears the verification', async () => {
      const photos = [photo('p1', { order: 0 }), photo('p2', { order: 1 })];
      prisma.profile.findUnique
        .mockResolvedValueOnce({ ...mockProfile, photos })
        .mockResolvedValueOnce({ ...mockProfile, photos: [photos[1], photos[0]] });
      prisma.photo.update.mockResolvedValue({});

      await service.reorderPhotos(mockUserId, ['p2', 'p1']);

      expect(prisma.user.updateMany).toHaveBeenCalledWith(CLEARED);
    });

    it('without a flagged primary, a reorder that keeps the lead keeps the verification', async () => {
      const photos = [photo('p1', { order: 0 }), photo('p2', { order: 1 })];
      prisma.profile.findUnique.mockResolvedValue({ ...mockProfile, photos });
      prisma.photo.update.mockResolvedValue({});

      await service.reorderPhotos(mockUserId, ['p1', 'p2']);

      expect(prisma.user.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('deleteAllUserPhotos', () => {
    it('should delete all photos from R2 (final and staging) and the database', async () => {
      prisma.profile.findUnique.mockResolvedValue(mockProfile);

      const count = await service.deleteAllUserPhotos(mockUserId);

      expect(storage.deleteByPrefix).toHaveBeenCalledWith(`photos/${mockUserId}/`);
      expect(storage.deleteByPrefix).toHaveBeenCalledWith(`staging/${mockUserId}/`);
      expect(prisma.photo.deleteMany).toHaveBeenCalled();
      expect(count).toBe(6);
    });

    it('clears the verification', async () => {
      prisma.profile.findUnique.mockResolvedValue(mockProfile);

      await service.deleteAllUserPhotos(mockUserId);

      expect(prisma.user.updateMany).toHaveBeenCalledWith(CLEARED);
    });
  });
});
