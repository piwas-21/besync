/**
 * Soul Verification Controller - HTTP tests
 *
 * Real Fastify app with the real multipart pipeline (FastifyMultipartSupport +
 * SelfieUploadInterceptor + multer), JwtAuthGuard and ValidationPipe; mocked
 * SoulVerificationService.
 */

import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { Injectable, ValidationPipe } from '@nestjs/common';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { PassportModule, PassportStrategy } from '@nestjs/passport';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { RedisService } from '../../../common/redis/redis.service';
import { SlidingWindowService } from '../../../common/redis/sliding-window.service';
import { createMockRedisService, MockRedisClient } from '../../../common/redis/testing/mock-redis';
import { SoulVerificationController } from './soul-verification.controller';
import { SoulVerificationService, VerificationStatus } from '../services/soul-verification.service';
import {
  FastifyMultipartSupport,
  SELFIE_MAX_BYTES,
} from '../interceptors/selfie-upload.interceptor';

// Multipart uploads and the hourly-quota tests go through the real pipeline and Lua scripts on a
// mock Redis; with several jest runs at once they can pass the default 5 s (T-095).
jest.setTimeout(30_000);

const SECRET = 'test-secret';
const ME = '11111111-1111-4111-8111-111111111111';
const BOUNDARY = 'testboundary';

@Injectable()
class TestJwtStrategy extends PassportStrategy(Strategy) {
  constructor() {
    super({ jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(), secretOrKey: SECRET });
  }
  validate(payload: { sub: string }) {
    return { id: payload.sub, sub: payload.sub };
  }
}

const service = {
  createVerificationRequest: jest.fn(),
  submitSelfie: jest.fn(),
  getUserVerificationState: jest.fn(),
};

interface FileSpec {
  field?: string;
  filename?: string;
  contentType?: string;
  content: Buffer;
}

/** First bytes of a real file of each allowed type. */
const SIGNATURES: Record<string, Buffer> = {
  'image/jpeg': Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]),
  'image/png': Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]),
  'image/webp': Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 ')]),
  'image/heic': Buffer.concat([
    Buffer.from([0, 0, 0, 0x18]),
    Buffer.from('ftypheic'),
    Buffer.alloc(4),
  ]),
};

/** A file of the given type, padded to `size` bytes. */
function sample(contentType: string, size = 0): Buffer {
  const head = SIGNATURES[contentType]!;
  return size > head.length ? Buffer.concat([head, Buffer.alloc(size - head.length, 1)]) : head;
}

function multipart(fields: Record<string, string>, file?: FileSpec): Buffer {
  const parts: Buffer[] = [];
  for (const [name, value] of Object.entries(fields)) {
    parts.push(
      Buffer.from(
        `--${BOUNDARY}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`
      )
    );
  }
  if (file) {
    parts.push(
      Buffer.from(
        `--${BOUNDARY}\r\nContent-Disposition: form-data; name="${file.field ?? 'selfie'}"; ` +
          `filename="${file.filename ?? 'selfie.jpg'}"\r\n` +
          `Content-Type: ${file.contentType ?? 'image/jpeg'}\r\n\r\n`
      ),
      file.content,
      Buffer.from('\r\n')
    );
  }
  parts.push(Buffer.from(`--${BOUNDARY}--\r\n`));
  return Buffer.concat(parts);
}

describe('SoulVerificationController', () => {
  let app: NestFastifyApplication;
  let headers: { authorization: string };

  const upload = (fields: Record<string, string>, file?: FileSpec, auth = true) =>
    app.inject({
      method: 'POST',
      url: '/verification/upload-selfie',
      headers: {
        ...(auth ? headers : {}),
        'content-type': `multipart/form-data; boundary=${BOUNDARY}`,
      },
      payload: multipart(fields, file),
    });

  let flushRedis: () => Promise<unknown>;

  // One Nest app for the whole file (building one per test timed out under parallel load, T-095);
  // the only per-test state is the in-memory Redis dataset, flushed before each test.
  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({ secret: SECRET }),
      ],
      controllers: [SoulVerificationController],
      providers: [
        TestJwtStrategy,
        FastifyMultipartSupport,
        { provide: SoulVerificationService, useValue: service },
        { provide: RedisService, useFactory: () => createMockRedisService() },
        SlidingWindowService,
      ],
    }).compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })
    );
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    headers = { authorization: `Bearer ${moduleRef.get(JwtService).sign({ sub: ME })}` };
    flushRedis = () =>
      (moduleRef.get(RedisService).getClient() as unknown as MockRedisClient).flushall();
  });
  afterAll(async () => {
    await app?.close();
  });
  beforeEach(async () => {
    await flushRedis();
    Object.values(service).forEach((fn) => fn.mockReset());
    service.submitSelfie.mockResolvedValue({
      id: 'req-1',
      status: VerificationStatus.VERIFIED,
      verified: true,
    });
  });

  it.each([
    ['POST', '/verification/initiate'],
    ['GET', '/verification/status'],
  ])('%s %s without JWT returns 401', async (method, url) => {
    const res = await app.inject({ method: method as any, url });
    expect(res.statusCode).toBe(401);
  });

  describe('POST /verification/upload-selfie', () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);

    it('requires a JWT and reads nothing without it', async () => {
      const res = await upload({ requestId: 'req-1' }, { content: jpeg }, false);

      expect(res.statusCode).toBe(401);
      expect(service.submitSelfie).not.toHaveBeenCalled();
    });

    it('hands the selfie bytes to the service for the logged-in user and returns the badge', async () => {
      const res = await upload({ requestId: 'req-1' }, { content: jpeg });

      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({
        id: 'req-1',
        status: 'verified',
        verified: true,
        badge: '🔮 Soul Verified',
      });
      expect(service.submitSelfie).toHaveBeenCalledTimes(1);
      const [userId, requestId, buffer] = service.submitSelfie.mock.calls[0];
      expect(userId).toBe(ME);
      expect(requestId).toBe('req-1');
      expect(Buffer.compare(buffer, jpeg)).toBe(0);
    });

    it('returns the failure reason without a badge when the comparison fails', async () => {
      service.submitSelfie.mockResolvedValue({
        id: 'req-1',
        status: VerificationStatus.FAILED,
        verified: false,
        reason: 'Faces do not match',
      });

      const res = await upload({ requestId: 'req-1' }, { content: jpeg });

      expect(res.statusCode).toBe(200);
      expect(res.json()).toMatchObject({ verified: false, reason: 'Faces do not match' });
      expect(res.json().badge).toBeUndefined();
    });

    it.each(['image/jpeg', 'image/png'])('accepts %s with matching bytes', async (contentType) => {
      const res = await upload(
        { requestId: 'req-1' },
        { content: sample(contentType), contentType }
      );

      expect(res.statusCode).toBe(200);
    });

    it.each(['image/heic', 'image/webp'])(
      'rejects a genuine %s selfie with 400 (Rekognition cannot read it), before the service',
      async (contentType) => {
        const res = await upload(
          { requestId: 'req-1' },
          { content: sample(contentType), contentType }
        );

        expect(res.statusCode).toBe(400);
        expect(res.json().message).toMatch(/JPEG or PNG/);
        expect(service.submitSelfie).not.toHaveBeenCalled();
      }
    );

    it.each([
      ['image/jpeg', 'image/png'],
      ['image/png', 'image/jpeg'],
      ['image/jpeg', 'image/heic'],
      ['image/png', 'image/webp'],
    ])('rejects a %s upload whose bytes are %s with 400', async (declared, actual) => {
      const res = await upload(
        { requestId: 'req-1' },
        { content: sample(actual), contentType: declared }
      );

      expect(res.statusCode).toBe(400);
      expect(res.json().message).toMatch(/does not match/);
      expect(service.submitSelfie).not.toHaveBeenCalled();
    });

    it.each([
      ['an HTML file renamed to jpeg', Buffer.from('<html><script>alert(1)</script></html>')],
      ['a PDF', Buffer.from('%PDF-1.7 ...')],
      ['an empty-looking file', Buffer.from([0x00])],
      ['a RIFF file that is not WebP', Buffer.from('RIFF\0\0\0\0WAVEfmt ')],
      ['an ftyp file with a video brand', Buffer.from([0, 0, 0, 0x18, ...Buffer.from('ftypmp42')])],
    ])('rejects %s declared as image/jpeg or its own type with 400', async (_label, content) => {
      for (const contentType of ['image/jpeg', 'image/webp', 'image/heic', 'image/png']) {
        const res = await upload({ requestId: 'req-1' }, { content, contentType });
        expect(res.statusCode).toBe(400);
      }
      expect(service.submitSelfie).not.toHaveBeenCalled();
    });

    it.each(['text/plain', 'application/pdf', 'image/gif', 'image/svg+xml'])(
      'rejects %s with 400 before the service is called',
      async (contentType) => {
        const res = await upload({ requestId: 'req-1' }, { content: jpeg, contentType });

        expect(res.statusCode).toBe(400);
        expect(res.json().message).toMatch(/JPEG or PNG/);
        expect(service.submitSelfie).not.toHaveBeenCalled();
      }
    );

    it('accepts a file of exactly 5 MB', async () => {
      const res = await upload(
        { requestId: 'req-1' },
        { content: sample('image/jpeg', SELFIE_MAX_BYTES) }
      );

      expect(res.statusCode).toBe(200);
    });

    it('rejects a file over 5 MB with 400 (not 413) and never calls the service', async () => {
      const res = await upload(
        { requestId: 'req-1' },
        { content: sample('image/jpeg', SELFIE_MAX_BYTES + 1) }
      );

      expect(res.statusCode).toBe(400);
      expect(res.json().message).toMatch(/5 MB/);
      expect(service.submitSelfie).not.toHaveBeenCalled();
    });

    it('rejects a request without a file with 400', async () => {
      const res = await upload({ requestId: 'req-1' });

      expect(res.statusCode).toBe(400);
      expect(res.json().message).toMatch(/required/);
      expect(service.submitSelfie).not.toHaveBeenCalled();
    });

    it('rejects a file on the wrong field with 400', async () => {
      const res = await upload({ requestId: 'req-1' }, { content: jpeg, field: 'photo' });

      expect(res.statusCode).toBe(400);
      expect(service.submitSelfie).not.toHaveBeenCalled();
    });

    it('rejects a missing requestId with 400', async () => {
      const res = await upload({}, { content: jpeg });

      expect(res.statusCode).toBe(400);
      expect(service.submitSelfie).not.toHaveBeenCalled();
    });

    it('rejects unknown form fields with 400', async () => {
      const res = await upload({ requestId: 'req-1', userId: 'someone-else' }, { content: jpeg });

      expect(res.statusCode).toBe(400);
      expect(service.submitSelfie).not.toHaveBeenCalled();
    });
  });

  describe('POST /verification/initiate', () => {
    it('creates a request for the logged-in user', async () => {
      service.createVerificationRequest.mockResolvedValue({
        id: 'req-1',
        status: VerificationStatus.PENDING,
        expiresAt: new Date('2026-01-01T00:15:00Z'),
      });

      const res = await app.inject({
        method: 'POST',
        url: '/verification/initiate',
        headers,
        payload: {},
      });

      expect(res.statusCode).toBe(200);
      expect(service.createVerificationRequest).toHaveBeenCalledWith(ME);
    });
  });

  describe('per-user hourly limits (Rekognition costs money)', () => {
    const initiate = () =>
      app.inject({ method: 'POST', url: '/verification/initiate', headers, payload: {} });

    it('initiate: 5 per hour, the 6th is 429', async () => {
      service.createVerificationRequest.mockResolvedValue({
        id: 'req-1',
        status: VerificationStatus.PENDING,
        expiresAt: new Date(),
      });

      for (let i = 0; i < 5; i++) expect((await initiate()).statusCode).toBe(200);
      const res = await initiate();

      expect(res.statusCode).toBe(429);
      expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
      expect(service.createVerificationRequest).toHaveBeenCalledTimes(5);
    });

    it('upload-selfie: 5 per hour, the 6th is 429 before any parsing or comparison', async () => {
      for (let i = 0; i < 5; i++) {
        expect(
          (await upload({ requestId: 'req-1' }, { content: sample('image/jpeg') })).statusCode
        ).toBe(200);
      }
      const res = await upload({ requestId: 'req-1' }, { content: sample('image/jpeg') });

      expect(res.statusCode).toBe(429);
      expect(service.submitSelfie).toHaveBeenCalledTimes(5);
    });

    it('upload-selfie: rejected files (wrong type, bad bytes, too big) do not use up the quota', async () => {
      for (let i = 0; i < 4; i++) {
        const badType = await upload(
          { requestId: 'req-1' },
          { content: sample('image/jpeg'), contentType: 'text/plain' }
        );
        const badBytes = await upload({ requestId: 'req-1' }, { content: Buffer.from('nope') });
        const tooBig = await upload(
          { requestId: 'req-1' },
          { content: sample('image/jpeg', SELFIE_MAX_BYTES + 1) }
        );
        const heic = await upload(
          { requestId: 'req-1' },
          { content: sample('image/heic'), contentType: 'image/heic' }
        );
        expect([
          badType.statusCode,
          badBytes.statusCode,
          tooBig.statusCode,
          heic.statusCode,
        ]).toEqual([400, 400, 400, 400]);
      }

      for (let i = 0; i < 5; i++) {
        expect(
          (await upload({ requestId: 'req-1' }, { content: sample('image/jpeg') })).statusCode
        ).toBe(200);
      }
      expect(
        (await upload({ requestId: 'req-1' }, { content: sample('image/jpeg') })).statusCode
      ).toBe(429);
    });

    it('initiate and upload have separate counters', async () => {
      service.createVerificationRequest.mockResolvedValue({
        id: 'req-1',
        status: VerificationStatus.PENDING,
        expiresAt: new Date(),
      });
      for (let i = 0; i < 5; i++) await initiate();

      const res = await upload({ requestId: 'req-1' }, { content: sample('image/jpeg') });

      expect(res.statusCode).toBe(200);
    });
  });

  describe('GET /verification/status', () => {
    it('is verified when the account says so', async () => {
      service.getUserVerificationState.mockResolvedValue({
        photoVerified: true,
        soulIdVerified: true,
        phoneVerified: true,
      });

      const res = await app.inject({ method: 'GET', url: '/verification/status', headers });

      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({
        id: ME,
        status: 'verified',
        isVerified: true,
        photoVerified: true,
        soulIdVerified: true,
        phoneVerified: true,
      });
      expect(service.getUserVerificationState).toHaveBeenCalledWith(ME);
    });

    it('is not_verified for a fresh account (no placeholder answer)', async () => {
      service.getUserVerificationState.mockResolvedValue({
        photoVerified: false,
        soulIdVerified: false,
        phoneVerified: true,
      });

      const res = await app.inject({ method: 'GET', url: '/verification/status', headers });

      expect(res.json()).toMatchObject({
        status: 'not_verified',
        isVerified: false,
        phoneVerified: true,
      });
    });
  });
});
