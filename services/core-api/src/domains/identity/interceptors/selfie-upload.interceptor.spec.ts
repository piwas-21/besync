/**
 * Selfie upload helpers - unit tests
 *
 * The multipart pipeline itself is covered over HTTP in
 * soul-verification.controller.spec.ts.
 */

import { BadRequestException, ForbiddenException } from '@nestjs/common';
import * as multer from 'multer';
import {
  detectImageType,
  FastifyMultipartSupport,
  toUploadHttpError,
} from './selfie-upload.interceptor';

describe('toUploadHttpError', () => {
  it('maps an oversize file to a 400 that names the limit', () => {
    const error = toUploadHttpError(new multer.MulterError('LIMIT_FILE_SIZE', 'selfie'));

    expect(error).toBeInstanceOf(BadRequestException);
    expect(error.message).toContain('5 MB');
  });

  it('maps an unexpected field to a 400', () => {
    const error = toUploadHttpError(new multer.MulterError('LIMIT_UNEXPECTED_FILE', 'photo'));

    expect(error).toBeInstanceOf(BadRequestException);
    expect(error.message).toContain('selfie');
  });

  it('maps any other multer error to a 400', () => {
    expect(toUploadHttpError(new multer.MulterError('LIMIT_FIELD_COUNT'))).toBeInstanceOf(
      BadRequestException
    );
  });

  it('keeps Nest HTTP errors (the MIME filter) as they are', () => {
    const forbidden = new ForbiddenException('nope');

    expect(toUploadHttpError(forbidden)).toBe(forbidden);
  });

  it('turns malformed multipart (plain errors) into a 400, not a 500', () => {
    expect(toUploadHttpError(new Error('Unexpected end of form'))).toBeInstanceOf(
      BadRequestException
    );
  });
});

describe('detectImageType', () => {
  const heif = (brand: string) =>
    Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from(`ftyp${brand}`), Buffer.alloc(4)]);

  it.each([
    ['jpeg', Buffer.from([0xff, 0xd8, 0xff, 0xdb, 0]), 'image/jpeg'],
    ['png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), 'image/png'],
    [
      'webp',
      Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP')]),
      'image/webp',
    ],
    ['heic', heif('heic'), 'image/heic'],
    ['heif (mif1 brand)', heif('mif1'), 'image/heic'],
  ])('recognises %s from its first bytes', (_name, bytes, expected) => {
    expect(detectImageType(bytes)).toBe(expected);
  });

  it.each([
    ['empty', Buffer.alloc(0)],
    ['too short', Buffer.from([0xff, 0xd8])],
    ['gif', Buffer.from('GIF89a......')],
    ['html', Buffer.from('<html></html>')],
    ['RIFF wav', Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WAVE')])],
    ['mp4 (ftyp isom)', heif('isom')],
  ])('returns null for %s', (_name, bytes) => {
    expect(detectImageType(bytes)).toBeNull();
  });
});

describe('FastifyMultipartSupport', () => {
  const supportFor = (instance: unknown) =>
    new FastifyMultipartSupport({ httpAdapter: { getInstance: () => instance } } as any);

  it('registers a pass-through multipart parser on Fastify', () => {
    const addContentTypeParser = jest.fn();

    supportFor({ addContentTypeParser, hasContentTypeParser: () => false }).onModuleInit();

    expect(addContentTypeParser).toHaveBeenCalledWith('multipart/form-data', expect.any(Function));
    // the parser leaves the body stream unread for multer
    const parser = addContentTypeParser.mock.calls[0][1];
    const done = jest.fn();
    parser({}, {}, done);
    expect(done).toHaveBeenCalledWith(null);
  });

  it('does not register a second parser when one already exists', () => {
    const addContentTypeParser = jest.fn();

    supportFor({ addContentTypeParser, hasContentTypeParser: () => true }).onModuleInit();

    expect(addContentTypeParser).not.toHaveBeenCalled();
  });

  it('does nothing on a non-Fastify adapter', () => {
    expect(() => supportFor({}).onModuleInit()).not.toThrow();
    expect(() => supportFor(undefined).onModuleInit()).not.toThrow();
  });
});
