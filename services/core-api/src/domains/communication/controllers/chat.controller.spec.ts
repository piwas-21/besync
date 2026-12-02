/**
 * Chat Controller - HTTP tests
 *
 * Real Fastify app, real JwtAuthGuard + ValidationPipe, mocked ChatService.
 */

import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { ForbiddenException, Injectable, NotFoundException, ValidationPipe } from '@nestjs/common';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { PassportModule, PassportStrategy } from '@nestjs/passport';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ChatController, VOICE_UPLOAD_RATE_LIMIT } from './chat.controller';
import { Reflector } from '@nestjs/core';
import { ThrottlerException } from '@nestjs/throttler';
import { UserThrottlerGuard } from '../../safety/guards/user-throttler.guard';
import { ChatService } from '../services/chat.service';
import { YourTurnService } from '../services/your-turn.service';
import { ChatGateway } from '../gateways/chat.gateway';
import { ReadReceiptsService } from '../services/read-receipts.service';
import { RedisService } from '../../../common/redis/redis.service';
import { SlidingWindowService } from '../../../common/redis/sliding-window.service';
import { createMockRedisService } from '../../../common/redis/testing/mock-redis';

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
  closeConversation: jest.fn(),
  createVoiceUpload: jest.fn(),
};
const receipts = { getSettings: jest.fn(), updateSettings: jest.fn() };
const yourTurn = { getStatus: jest.fn() };
const gateway = { emitConversationClosed: jest.fn(), pushConversationClosed: jest.fn() };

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
      providers: [
        TestJwtStrategy,
        { provide: ChatService, useValue: service },
        { provide: YourTurnService, useValue: yourTurn },
        { provide: ChatGateway, useValue: gateway },
        { provide: ReadReceiptsService, useValue: receipts },
        { provide: RedisService, useFactory: () => createMockRedisService() },
        SlidingWindowService,
      ],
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
    ['POST', `/chat/conversations/${CONVERSATION}/close`],
    ['GET', '/chat/your-turn'],
    ['GET', '/chat/settings'],
    ['PATCH', '/chat/settings'],
    ['POST', `/chat/conversations/${CONVERSATION}/voice-upload`],
  ])('%s %s without JWT returns 401', async (method, url) => {
    const res = await app.inject({ method: method as any, url });
    expect(res.statusCode).toBe(401);
  });

  describe('chat settings', () => {
    it('GET returns the settings of the caller', async () => {
      receipts.getSettings.mockResolvedValue({ readReceipts: true });
      const res = await app.inject({ method: 'GET', url: '/chat/settings', headers });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ readReceipts: true });
      expect(receipts.getSettings).toHaveBeenCalledWith(ME);
    });

    it('PATCH stores readReceipts for the caller and returns the same shape', async () => {
      receipts.updateSettings.mockResolvedValue({ readReceipts: false });
      const res = await app.inject({
        method: 'PATCH',
        url: '/chat/settings',
        headers,
        payload: { readReceipts: false },
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ readReceipts: false });
      expect(receipts.updateSettings).toHaveBeenCalledWith(ME, false);
    });

    it.each([[{}], [{ readReceipts: true, other: 1 }]])(
      'PATCH rejects the body %j with 400',
      async (payload) => {
        const res = await app.inject({ method: 'PATCH', url: '/chat/settings', headers, payload });
        expect(res.statusCode).toBe(400);
        expect(receipts.updateSettings).not.toHaveBeenCalled();
      }
    );
  });

  describe('POST /chat/conversations/:id/voice-upload', () => {
    const url = `/chat/conversations/${CONVERSATION}/voice-upload`;

    it('returns the presigned upload for a valid duration', async () => {
      const upload = {
        voiceKey: 'voice/x/chat/y.m4a',
        uploadUrl: 'https://r2/put',
        expiresIn: 300,
      };
      service.createVoiceUpload.mockResolvedValue(upload);
      const res = await app.inject({ method: 'POST', url, headers, payload: { durationSec: 12 } });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual(upload);
      expect(service.createVoiceUpload).toHaveBeenCalledWith(ME, CONVERSATION);
    });

    it.each([[0], [61], [1.5], ['x']])('rejects durationSec %p with 400', async (durationSec) => {
      const res = await app.inject({ method: 'POST', url, headers, payload: { durationSec } });
      expect(res.statusCode).toBe(400);
      expect(service.createVoiceUpload).not.toHaveBeenCalled();
    });

    it('passes the service refusal through (not a participant: 403)', async () => {
      service.createVoiceUpload.mockRejectedValue(new ForbiddenException('no'));
      const res = await app.inject({ method: 'POST', url, headers, payload: { durationSec: 5 } });
      expect(res.statusCode).toBe(403);
    });

    it('limits a user to 30 upload URLs per 10 minutes, other users are not affected', async () => {
      const guard = new UserThrottlerGuard(
        new Reflector(),
        new SlidingWindowService(createMockRedisService())
      );
      const context = (sub: string) =>
        ({
          getHandler: () => ChatController.prototype.createVoiceUpload,
          getClass: () => ChatController,
          switchToHttp: () => ({
            getRequest: () => ({ user: { sub } }),
            getResponse: () => ({ header: jest.fn() }),
          }),
        }) as never;

      expect(VOICE_UPLOAD_RATE_LIMIT).toMatchObject({ limit: 30, ttl: 10 * 60 * 1000 });
      for (let i = 0; i < 30; i++)
        await expect(guard.canActivate(context('a'))).resolves.toBe(true);
      await expect(guard.canActivate(context('a'))).rejects.toThrow(ThrottlerException);
      await expect(guard.canActivate(context('b'))).resolves.toBe(true);
    });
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

  describe('GET /chat/your-turn', () => {
    it('returns the count and the cap', async () => {
      yourTurn.getStatus.mockResolvedValue({ yourTurnCount: 4, yourTurnCap: 6 });
      const res = await app.inject({ method: 'GET', url: '/chat/your-turn', headers });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ yourTurnCount: 4, yourTurnCap: 6 });
      expect(yourTurn.getStatus).toHaveBeenCalledWith(ME);
    });
  });

  describe('POST /chat/conversations/:id/close', () => {
    const url = `/chat/conversations/${CONVERSATION}/close`;
    const closed = {
      conversationId: CONVERSATION,
      closedBy: ME,
      recipientId: 'other',
      message: { id: MESSAGE, systemKey: 'not_ready' },
    };

    beforeEach(() => {
      gateway.emitConversationClosed.mockReset();
      gateway.pushConversationClosed.mockReset().mockResolvedValue(undefined);
    });

    it('closes with the default key, emits the socket event, hides the recipient id', async () => {
      service.closeConversation.mockResolvedValue(closed);

      const res = await app.inject({ method: 'POST', url, headers });

      expect(res.statusCode).toBe(200);
      expect(service.closeConversation).toHaveBeenCalledWith(ME, CONVERSATION, undefined);
      expect(res.json()).toEqual({
        conversationId: CONVERSATION,
        closedBy: ME,
        message: closed.message,
      });
      expect(gateway.emitConversationClosed).toHaveBeenCalledWith(
        { conversationId: CONVERSATION, closedBy: ME, message: closed.message },
        'other'
      );
    });

    it('pushes the other person after the socket emit, without waiting for it', async () => {
      service.closeConversation.mockResolvedValue(closed);
      const order: string[] = [];
      gateway.emitConversationClosed.mockImplementation(() => order.push('emit'));
      gateway.pushConversationClosed.mockImplementation(() => {
        order.push('push');
        return new Promise(() => undefined); // never settles
      });

      const res = await app.inject({ method: 'POST', url, headers });

      expect(res.statusCode).toBe(200);
      expect(order).toEqual(['emit', 'push']);
      expect(gateway.pushConversationClosed).toHaveBeenCalledWith({
        conversationId: CONVERSATION,
        closedBy: ME,
      });
    });

    it('still answers when the push rejects', async () => {
      service.closeConversation.mockResolvedValue(closed);
      gateway.pushConversationClosed.mockRejectedValue(new Error('push down'));

      const res = await app.inject({ method: 'POST', url, headers });

      expect(res.statusCode).toBe(200);
      expect(res.json().conversationId).toBe(CONVERSATION);
    });

    it('passes a valid messageKey and rejects an unknown one with 400', async () => {
      service.closeConversation.mockResolvedValue(closed);
      await app.inject({ method: 'POST', url, headers, payload: { messageKey: 'not_ready' } });
      expect(service.closeConversation).toHaveBeenCalledWith(ME, CONVERSATION, 'not_ready');

      service.closeConversation.mockClear();
      const bad = await app.inject({
        method: 'POST',
        url,
        headers,
        payload: { messageKey: 'rude' },
      });
      expect(bad.statusCode).toBe(400);
      expect(service.closeConversation).not.toHaveBeenCalled();
    });

    it('answers 404 for a foreign or already closed conversation and emits nothing', async () => {
      service.closeConversation.mockRejectedValue(new NotFoundException('Conversation not found'));
      const res = await app.inject({ method: 'POST', url, headers });
      expect(res.statusCode).toBe(404);
      expect(gateway.emitConversationClosed).not.toHaveBeenCalled();
      expect(gateway.pushConversationClosed).not.toHaveBeenCalled();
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
