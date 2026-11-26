/**
 * Chat Controller - HTTP tests
 *
 * Real Fastify app, real JwtAuthGuard + ValidationPipe, mocked ChatService.
 */

import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { ForbiddenException, Injectable, ValidationPipe } from '@nestjs/common';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { PassportModule, PassportStrategy } from '@nestjs/passport';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ChatController } from './chat.controller';
import { ChatService } from '../services/chat.service';

const SECRET = 'test-secret';
const ME = '11111111-1111-4111-8111-111111111111';
const CONVERSATION = '44444444-4444-4444-8444-444444444444';
const MATCH = '55555555-5555-4555-8555-555555555555';
const MESSAGE = '66666666-6666-4666-8666-666666666666';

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
  getUserConversations: jest.fn().mockResolvedValue([]),
  getMessages: jest.fn().mockResolvedValue([]),
  createConversation: jest.fn(),
};

describe('ChatController', () => {
  let app: NestFastifyApplication;
  let headers: { authorization: string };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({ secret: SECRET }),
      ],
      controllers: [ChatController],
      providers: [TestJwtStrategy, { provide: ChatService, useValue: service }],
    }).compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      })
    );
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    headers = { authorization: `Bearer ${moduleRef.get(JwtService).sign({ sub: ME })}` };
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(() => jest.clearAllMocks());

  it.each([
    ['GET', '/chat/conversations'],
    ['GET', `/chat/conversations/${CONVERSATION}/messages`],
    ['POST', `/chat/conversations/${MATCH}`],
  ])('%s %s without JWT returns 401', async (method, url) => {
    const res = await app.inject({ method: method as any, url });
    expect(res.statusCode).toBe(401);
  });

  describe('GET /chat/conversations', () => {
    it('passes an optional limit to the service and leaves it undefined otherwise', async () => {
      await app.inject({ method: 'GET', url: '/chat/conversations?limit=25', headers });
      expect(service.getUserConversations).toHaveBeenCalledWith(ME, 25);

      await app.inject({ method: 'GET', url: '/chat/conversations', headers });
      expect(service.getUserConversations).toHaveBeenLastCalledWith(ME, undefined);
    });

    it.each([['limit=0'], ['limit=201'], ['limit=abc'], ['unknown=1']])(
      'rejects invalid query %s with 400',
      async (query) => {
        const res = await app.inject({
          method: 'GET',
          url: `/chat/conversations?${query}`,
          headers,
        });
        expect(res.statusCode).toBe(400);
        expect(service.getUserConversations).not.toHaveBeenCalled();
      }
    );
  });

  describe('GET /chat/conversations/:id/messages', () => {
    const url = `/chat/conversations/${CONVERSATION}/messages`;

    it('passes limit, before and beforeCreatedAt through to the service', async () => {
      const res = await app.inject({
        method: 'GET',
        url: `${url}?limit=20&before=${MESSAGE}&beforeCreatedAt=2026-01-01T10:00:00.000Z`,
        headers,
      });

      expect(res.statusCode).toBe(200);
      expect(service.getMessages).toHaveBeenCalledWith(
        ME,
        CONVERSATION,
        20,
        MESSAGE,
        '2026-01-01T10:00:00.000Z'
      );
    });

    it('defaults to 50 messages and no cursor', async () => {
      await app.inject({ method: 'GET', url, headers });

      expect(service.getMessages).toHaveBeenCalledWith(ME, CONVERSATION, 50, undefined, undefined);
    });

    it.each([
      ['limit=0'],
      ['limit=101'],
      ['limit=abc'],
      ['before=not-a-uuid'],
      ['beforeCreatedAt=yesterday'],
      ['unknown=1'],
    ])('rejects invalid query %s with 400', async (query) => {
      const res = await app.inject({ method: 'GET', url: `${url}?${query}`, headers });

      expect(res.statusCode).toBe(400);
      expect(service.getMessages).not.toHaveBeenCalled();
    });

    it('rejects a non-UUID conversation id with 400', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/chat/conversations/nope/messages',
        headers,
      });

      expect(res.statusCode).toBe(400);
    });
  });

  describe('POST /chat/conversations/:matchId', () => {
    it('creates the conversation for the logged-in user', async () => {
      service.createConversation.mockResolvedValue(CONVERSATION);

      const res = await app.inject({
        method: 'POST',
        url: `/chat/conversations/${MATCH}`,
        headers,
      });

      expect(res.statusCode).toBe(201);
      expect(res.json()).toEqual({ conversationId: CONVERSATION });
      expect(service.createConversation).toHaveBeenCalledWith(ME, MATCH);
    });

    it('answers 403 when the service refuses (not a participant / match not active)', async () => {
      service.createConversation.mockRejectedValue(
        new ForbiddenException({ message: 'no', code: 'CONVERSATION_UNAVAILABLE' })
      );

      const res = await app.inject({
        method: 'POST',
        url: `/chat/conversations/${MATCH}`,
        headers,
      });

      expect(res.statusCode).toBe(403);
    });

    it('rejects a non-UUID match id with 400', async () => {
      const res = await app.inject({ method: 'POST', url: '/chat/conversations/nope', headers });

      expect(res.statusCode).toBe(400);
      expect(service.createConversation).not.toHaveBeenCalled();
    });
  });
});
