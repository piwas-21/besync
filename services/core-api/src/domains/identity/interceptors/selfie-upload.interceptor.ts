/**
 * Selfie Upload
 *
 * Parses the multipart `selfie` upload of POST /verification/upload-selfie
 * with multer (memory storage, nothing touches disk: GDPR) and enforces a
 * 5 MB size limit and an image MIME allow-list. Violations are 400s.
 *
 * Nest's FileInterceptor cannot be used here: the API runs on Fastify, where
 * multer must read the raw Node request. This interceptor does exactly that and
 * copies `file` / `body` back onto the Fastify request so @UploadedFile() and
 * @Body() work as usual. Fastify itself must not reject multipart bodies with a
 * 415: see {@link FastifyMultipartSupport}.
 */

import {
  BadRequestException,
  CallHandler,
  ExecutionContext,
  HttpException,
  Injectable,
  NestInterceptor,
  OnModuleInit,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import * as multer from 'multer';
import { Observable } from 'rxjs';

export const SELFIE_MAX_BYTES = 5 * 1024 * 1024;
export const SELFIE_FIELD = 'selfie';
export const SELFIE_MIME_TYPES: readonly string[] = [
  'image/jpeg',
  'image/png',
  'image/heic',
  'image/webp',
];

type NodeRequest = Record<string, any>;

function selfieFileFilter(
  _req: unknown,
  file: { mimetype: string },
  callback: (error: Error | null, acceptFile?: boolean) => void,
): void {
  if (SELFIE_MIME_TYPES.includes(file.mimetype)) {
    callback(null, true);
    return;
  }
  callback(new BadRequestException('Selfie must be a JPEG, PNG, HEIC or WebP image'));
}

/** Turn multer / busboy failures into 400s; pass Nest HTTP errors through. */
export function toUploadHttpError(error: unknown): HttpException {
  if (error instanceof HttpException) return error;
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return new BadRequestException(`Selfie must be ${SELFIE_MAX_BYTES / (1024 * 1024)} MB or smaller`);
    }
    if (error.code === 'LIMIT_UNEXPECTED_FILE') {
      return new BadRequestException(`Unexpected file field; use "${SELFIE_FIELD}"`);
    }
    return new BadRequestException(error.message);
  }
  return new BadRequestException('Invalid upload');
}

@Injectable()
export class SelfieUploadInterceptor implements NestInterceptor {
  private readonly parse = multer({
    storage: multer.memoryStorage(),
    // busboy treats a file that reaches the limit as truncated, so +1 keeps a
    // file of exactly 5 MB valid while anything larger is still refused.
    limits: { fileSize: SELFIE_MAX_BYTES + 1, files: 1, fields: 5 },
    fileFilter: selfieFileFilter,
  }).single(SELFIE_FIELD);

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    const http = context.switchToHttp();
    const req = http.getRequest<NodeRequest>();
    const res = http.getResponse<NodeRequest>();
    // Fastify wraps the Node request/response in `.raw`; Express passes them as they are.
    const rawReq: NodeRequest = req.raw ?? req;
    const rawRes: NodeRequest = res.raw ?? res;

    await new Promise<void>((resolve, reject) => {
      this.parse(rawReq as any, rawRes as any, (error: unknown) =>
        error ? reject(toUploadHttpError(error)) : resolve(),
      );
    });

    req.file = rawReq.file;
    req.body = rawReq.body;
    return next.handle();
  }
}

/**
 * Lets multipart requests through Fastify untouched (without a parser Fastify
 * answers 415 before any handler runs). The body stream is left unread for
 * {@link SelfieUploadInterceptor}. Skipped when the adapter is not Fastify or
 * something else already registered a multipart parser.
 */
@Injectable()
export class FastifyMultipartSupport implements OnModuleInit {
  constructor(private readonly adapterHost: HttpAdapterHost) {}

  onModuleInit(): void {
    const instance = this.adapterHost.httpAdapter?.getInstance?.() as
      | {
          addContentTypeParser?: (type: string, fn: (...args: any[]) => void) => void;
          hasContentTypeParser?: (type: string) => boolean;
        }
      | undefined;

    if (typeof instance?.addContentTypeParser !== 'function') return;
    if (instance.hasContentTypeParser?.('multipart/form-data')) return;

    instance.addContentTypeParser(
      'multipart/form-data',
      (_req: unknown, _payload: unknown, done: (error: Error | null) => void) => done(null),
    );
  }
}
