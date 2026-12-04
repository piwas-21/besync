import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { MAX_PHOTOS } from '../services/photo-helpers';
import { ConfirmUploadDto, ReorderPhotosDto, RequestUploadDto } from './photo.dto';

// Same options as the global ValidationPipe in main.ts.
const errorsFor = async <T extends object>(cls: new () => T, plain: object) =>
  (
    await validate(plainToInstance(cls, plain), { whitelist: true, forbidNonWhitelisted: true })
  ).map((e) => e.property);

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

describe('RequestUploadDto', () => {
  it('accepts the body the app sends', async () => {
    expect(await errorsFor(RequestUploadDto, { contentType: 'image/jpeg' })).toEqual([]);
    expect(await errorsFor(RequestUploadDto, { contentType: 'image/png', isLive: true })).toEqual(
      []
    );
  });

  it('rejects a missing or non-string content type, a non-boolean isLive and unknown fields', async () => {
    expect(await errorsFor(RequestUploadDto, {})).toContain('contentType');
    expect(await errorsFor(RequestUploadDto, { contentType: 1 })).toContain('contentType');
    expect(await errorsFor(RequestUploadDto, { contentType: 'x'.repeat(101) })).toContain(
      'contentType'
    );
    expect(
      await errorsFor(RequestUploadDto, { contentType: 'image/jpeg', isLive: 'yes' })
    ).toContain('isLive');
    expect(await errorsFor(RequestUploadDto, { contentType: 'image/jpeg', url: 'x' })).toContain(
      'url'
    );
  });
});

describe('ConfirmUploadDto', () => {
  it('accepts an empty body (what the app sends) and the optional flags', async () => {
    expect(await errorsFor(ConfirmUploadDto, {})).toEqual([]);
    expect(await errorsFor(ConfirmUploadDto, { isPrimary: true, isLive: false })).toEqual([]);
  });

  it('rejects non-boolean flags and unknown fields', async () => {
    expect(await errorsFor(ConfirmUploadDto, { isPrimary: 'true' })).toContain('isPrimary');
    expect(await errorsFor(ConfirmUploadDto, { profileId: id(1) })).toContain('profileId');
  });
});

describe('ReorderPhotosDto', () => {
  it('accepts up to MAX_PHOTOS unique photo ids', async () => {
    const ids = Array.from({ length: MAX_PHOTOS }, (_, i) => id(i + 1));
    expect(await errorsFor(ReorderPhotosDto, { photoIds: ids })).toEqual([]);
  });

  it('rejects a missing list, too many ids, duplicates and non-uuid values', async () => {
    const tooMany = Array.from({ length: MAX_PHOTOS + 1 }, (_, i) => id(i + 1));
    expect(await errorsFor(ReorderPhotosDto, {})).toContain('photoIds');
    expect(await errorsFor(ReorderPhotosDto, { photoIds: 'p1' })).toContain('photoIds');
    expect(await errorsFor(ReorderPhotosDto, { photoIds: tooMany })).toContain('photoIds');
    expect(await errorsFor(ReorderPhotosDto, { photoIds: [id(1), id(1)] })).toContain('photoIds');
    expect(await errorsFor(ReorderPhotosDto, { photoIds: ['p1'] })).toContain('photoIds');
  });
});
