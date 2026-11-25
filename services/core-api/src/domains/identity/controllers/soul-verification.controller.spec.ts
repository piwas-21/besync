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
import { SoulVerificationController } from './soul-verification.controller';
import {
  SoulVerificationService,
  VerificationStatus,
} from '../services/soul-verification.service';
import {
  FastifyMultipartSupport,
  SELFIE_MAX_BYTES,
} from '../interceptors/selfie-upload.interceptor';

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

function multipart(fields: Record<string, string>, file?: FileSpec): Buffer {
  const parts: Buffer[] = [];
  for (const [name, value] of Object.entries(fields)) {
    parts.push(
      Buffer.from(
        `--${BOUNDARY}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`,
      ),
    );
  }
  if (file) {
    parts.push(
      Buffer.from(
        `--${BOUNDARY}\r\nContent-Disposition: form-data; name="${file.field ?? 'selfie'}"; ` +
          `filename="${file.filename ?? 'selfie.jpg'}"\r\n` +
          `Content-Type: ${file.contentType ?? 'image/jpeg'}\r\n\r\n`,
      ),
      file.content,
      Buffer.from('\r\n'),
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

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [PassportModule.register({ defaultStrategy: 'jwt' }), JwtModule.register({ secret: SECRET })],
      controllers: [SoulVerificationController],
      providers: [
        TestJwtStrategy,
        FastifyMultipartSupport,
        { provide: SoulVerificationService, useValue: service },
      ],
    }).compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    headers = { authorization: `Bearer ${moduleRef.get(JwtService).sign({ sub: ME })}` };
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(() => {
    jest.clearAllMocks();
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

    it.each(['image/jpeg', 'image/png', 'image/heic', 'image/webp'])('accepts %s', async (contentType) => {
      const res = await upload({ requestId: 'req-1' }, { content: jpeg, contentType });

      expect(res.statusCode).toBe(200);
    });

    it.each(['text/plain', 'application/pdf', 'image/gif', 'image/svg+xml'])(
      'rejects %s with 400 before the service is called',
      async (contentType) => {
        const res = await upload({ requestId: 'req-1' }, { content: jpeg, contentType });

        expect(res.statusCode).toBe(400);
        expect(res.json().message).toMatch(/JPEG, PNG, HEIC or WebP/);
        expect(service.submitSelfie).not.toHaveBeenCalled();
      },
    );

    it('accepts a file of exactly 5 MB', async () => {
      const res = await upload(
        { requestId: 'req-1' },
        { content: Buffer.alloc(SELFIE_MAX_BYTES, 1) },
      );

      expect(res.statusCode).toBe(200);
    });

    it('rejects a file over 5 MB with 400 (not 413) and never calls the service', async () => {
      const res = await upload(
        { requestId: 'req-1' },
        { content: Buffer.alloc(SELFIE_MAX_BYTES + 1, 1) },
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
