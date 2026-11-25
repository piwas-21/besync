/**
 * Selfie upload helpers - unit tests
 *
 * The multipart pipeline itself is covered over HTTP in
 * soul-verification.controller.spec.ts.
 */

import { BadRequestException, ForbiddenException } from '@nestjs/common';
import * as multer from 'multer';
import {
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
      BadRequestException,
    );
  });

  it('keeps Nest HTTP errors (the MIME filter) as they are', () => {
    const forbidden = new ForbiddenException('nope');

    expect(toUploadHttpError(forbidden)).toBe(forbidden);
  });

  it('turns malformed multipart (plain errors) into a 400, not a 500', () => {
    expect(toUploadHttpError(new Error('Unexpected end of form'))).toBeInstanceOf(
      BadRequestException,
    );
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
