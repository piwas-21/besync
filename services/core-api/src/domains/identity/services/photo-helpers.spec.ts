import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import {
  MAX_PHOTOS,
  assertPhotoIdsOwned,
  extractKeyFromUrl,
  getExtensionFromMimeType,
  isNoSuchKey,
  isUniqueViolation,
  mapRecordNotFound,
  toPhotoRecord,
  tooManyPhotos,
} from './photo-helpers';

describe('photo-helpers', () => {
  it('tooManyPhotos names the cap', () => {
    const error = tooManyPhotos();
    expect(error).toBeInstanceOf(BadRequestException);
    expect(error.message).toContain(`Maximum ${MAX_PHOTOS} photos`);
  });

  it('toPhotoRecord copies only the record fields', () => {
    const createdAt = new Date();
    const row = { id: 'p', url: 'u', isPrimary: true, isLive: false, order: 2, createdAt, x: 1 };
    expect(toPhotoRecord(row)).toEqual({
      id: 'p',
      url: 'u',
      isPrimary: true,
      isLive: false,
      order: 2,
      createdAt,
    });
  });

  it('assertPhotoIdsOwned accepts owned ids and rejects foreign ones with 403', () => {
    expect(() => assertPhotoIdsOwned([{ id: 'a' }, { id: 'b' }], ['b', 'a'])).not.toThrow();
    expect(() => assertPhotoIdsOwned([{ id: 'a' }], ['a', 'x'])).toThrow(ForbiddenException);
  });

  it('isUniqueViolation recognises Prisma P2002 only', () => {
    expect(isUniqueViolation({ code: 'P2002' })).toBe(true);
    expect(isUniqueViolation({ code: 'P2025' })).toBe(false);
    expect(isUniqueViolation(null)).toBe(false);
  });

  it('mapRecordNotFound turns P2025 into 404 and rethrows anything else', () => {
    expect(() => mapRecordNotFound({ code: 'P2025' })).toThrow(NotFoundException);
    const other = new Error('boom');
    expect(() => mapRecordNotFound(other)).toThrow(other);
  });

  it('isNoSuchKey checks name, Code and code', () => {
    expect(isNoSuchKey({ name: 'NoSuchKey' })).toBe(true);
    expect(isNoSuchKey({ Code: 'NoSuchKey' })).toBe(true);
    expect(isNoSuchKey({ code: 'NoSuchKey' })).toBe(true);
    expect(isNoSuchKey(new Error('x'))).toBe(false);
    expect(isNoSuchKey(undefined)).toBe(false);
  });

  it('getExtensionFromMimeType maps known types and defaults to jpg', () => {
    expect(getExtensionFromMimeType('image/png')).toBe('png');
    expect(getExtensionFromMimeType('image/heif')).toBe('heif');
    expect(getExtensionFromMimeType('application/pdf')).toBe('jpg');
  });

  it('extractKeyFromUrl returns the path without its leading slash, null for non-URLs', () => {
    expect(extractKeyFromUrl('https://cdn.example.com/photos/u/p.jpg')).toBe('photos/u/p.jpg');
    expect(extractKeyFromUrl('not a url')).toBeNull();
  });
});
