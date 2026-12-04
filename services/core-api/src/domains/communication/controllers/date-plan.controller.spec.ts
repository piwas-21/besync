/**
 * Date Plan Controller - HTTP tests (T-071)
 *
 * Real Fastify app, real JwtAuthGuard + ValidationPipe, mocked DatePlanService and gateway.
 */

import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { Injectable, NotFoundException, ValidationPipe } from '@nestjs/common';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { PassportModule, PassportStrategy } from '@nestjs/passport';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { DatePlanController } from './date-plan.controller';
import { DatePlanService } from '../services/date-plan.service';
import { ChatGateway } from '../gateways/chat.gateway';

const SECRET = 'test-secret';
const ME = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const CONV = '44444444-4444-4444-8444-444444444444';
const PLAN = '77777777-7777-4777-8777-777777777777';
const BASE = `/chat/conversations/${CONV}`;

@Injectable()
class TestJwtStrategy extends PassportStrategy(Strategy) {
  constructor() {
    super({ jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(), secretOrKey: SECRET });
  }
  validate(payload: { sub: string }) {
    return { id: payload.sub, sub: payload.sub };
  }
}

const planView = { id: PLAN, conversationId: CONV, state: 'PROPOSED' };
const change = {
  plan: planView,
  message: { id: 'm1', systemKey: 'date_proposed', systemRef: PLAN },
  participantIds: [ME, OTHER],
  actorId: ME,
};
const service = {
  setAvailability: jest.fn(),
  getAvailability: jest.fn(),
  getCurrentPlan: jest.fn(),
  propose: jest.fn(),
  accept: jest.fn(),
  decline: jest.fn(),
  cancel: jest.fn(),
  setCheckIn: jest.fn(),
  removeCheckIn: jest.fn(),
};
const gateway = { emitDatePlanUpdated: jest.fn(), pushDatePlanChange: jest.fn() };

describe('DatePlanController', () => {
  let app: NestFastifyApplication;
  let headers: { authorization: string };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({ secret: SECRET }),
      ],
      controllers: [DatePlanController],
      providers: [
        TestJwtStrategy,
        { provide: DatePlanService, useValue: service },
        { provide: ChatGateway, useValue: gateway },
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
  beforeEach(() => {
    jest.clearAllMocks();
    service.propose.mockResolvedValue(change);
    service.accept.mockResolvedValue(change);
    service.decline.mockResolvedValue(change);
    service.cancel.mockResolvedValue(change);
    gateway.pushDatePlanChange.mockResolvedValue(undefined);
  });

  const call = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: object) =>
    app.inject({ method, url, headers, ...(payload ? { payload } : {}) });

  it('requires a login', async () => {
    const res = await app.inject({ method: 'GET', url: `${BASE}/availability` });
    expect(res.statusCode).toBe(401);
  });

  describe('availability', () => {
    it('PUT passes the dates and returns { myDates, overlap }', async () => {
      service.setAvailability.mockResolvedValue({ myDates: ['2026-12-06'], overlap: [] });
      const res = await call('PUT', `${BASE}/availability`, { dates: ['2026-12-06'] });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ myDates: ['2026-12-06'], overlap: [] });
      expect(service.setAvailability).toHaveBeenCalledWith(ME, CONV, ['2026-12-06']);
    });

    it.each([
      ['no dates', { dates: [] }],
      ['more than 7', { dates: Array.from({ length: 8 }, (_, i) => `2026-12-0${i + 1}`) }],
      ['duplicates', { dates: ['2026-12-06', '2026-12-06'] }],
      ['a datetime', { dates: ['2026-12-06T10:00:00Z'] }],
      ['text', { dates: ['tomorrow'] }],
      ['an unknown field', { dates: ['2026-12-06'], theirs: true }],
    ])('PUT rejects %s with 400', async (_label, body) => {
      const res = await call('PUT', `${BASE}/availability`, body);
      expect(res.statusCode).toBe(400);
      expect(service.setAvailability).not.toHaveBeenCalled();
    });

    it('a non-UUID conversation id is 400, an unknown one is the services 404', async () => {
      expect((await call('GET', '/chat/conversations/nope/availability')).statusCode).toBe(400);
      service.getAvailability.mockRejectedValue(new NotFoundException());
      expect((await call('GET', `${BASE}/availability`)).statusCode).toBe(404);
    });
  });

  describe('propose', () => {
    const body = { date: '2026-12-06', time: '19:30', place: 'Cafe Zuid' };

    it('creates the plan, tells both users over the socket and does not leak the id list', async () => {
      const res = await call('POST', `${BASE}/date-plan`, { ...body, note: 'See you there' });

      expect(res.statusCode).toBe(201);
      expect(res.json()).toEqual({ plan: planView, message: change.message });
      expect(service.propose).toHaveBeenCalledWith(ME, CONV, {
        ...body,
        note: 'See you there',
      });
      expect(gateway.emitDatePlanUpdated).toHaveBeenCalledWith(
        { conversationId: CONV, plan: planView, message: change.message },
        [ME, OTHER]
      );
    });

    it('cleans the place like a like note: control and bidi characters go, it is trimmed', async () => {
      await call('POST', `${BASE}/date-plan`, {
        ...body,
        place: '  Cafe\u0000 \u202eZuid\u200b  ',
      });
      expect(service.propose.mock.calls[0]![2].place).toBe('Cafe Zuid');
    });

    it('counts place and note in code points, not UTF-16 units', async () => {
      const ok = await call('POST', `${BASE}/date-plan`, {
        ...body,
        place: '\u{1F37A}'.repeat(120),
        note: '\u{1F37A}'.repeat(300),
      });
      expect(ok.statusCode).toBe(201);
      const tooLong = await call('POST', `${BASE}/date-plan`, {
        ...body,
        place: '\u{1F37A}'.repeat(121),
      });
      expect(tooLong.statusCode).toBe(400);
      const noteTooLong = await call('POST', `${BASE}/date-plan`, {
        ...body,
        note: 'x'.repeat(301),
      });
      expect(noteTooLong.statusCode).toBe(400);
    });

    it.each([
      ['no place', { ...body, place: undefined }],
      ['a place of only invisible characters', { ...body, place: '\u200b \u0000' }],
      ['a 24:00 time', { ...body, time: '24:00' }],
      ['a time without leading zero', { ...body, time: '7:30' }],
      ['a datetime as date', { ...body, date: '2026-12-06T19:30:00Z' }],
      ['an unknown field', { ...body, venue: 'x' }],
    ])('rejects %s with 400', async (_label, payload) => {
      const res = await call('POST', `${BASE}/date-plan`, payload);
      expect(res.statusCode).toBe(400);
      expect(service.propose).not.toHaveBeenCalled();
      expect(gateway.emitDatePlanUpdated).not.toHaveBeenCalled();
    });

    it('a service refusal sends no socket event', async () => {
      service.propose.mockRejectedValue(new NotFoundException());
      const res = await call('POST', `${BASE}/date-plan`, body);
      expect(res.statusCode).toBe(404);
      expect(gateway.emitDatePlanUpdated).not.toHaveBeenCalled();
    });
  });

  describe('answer and cancel', () => {
    it('accept and decline answer 200 and emit the update', async () => {
      const accepted = await call('POST', `${BASE}/date-plan/${PLAN}/accept`);
      const declined = await call('POST', `${BASE}/date-plan/${PLAN}/decline`);
      expect([accepted.statusCode, declined.statusCode]).toEqual([200, 200]);
      expect(service.accept).toHaveBeenCalledWith(ME, CONV, PLAN);
      expect(service.decline).toHaveBeenCalledWith(ME, CONV, PLAN);
      expect(gateway.emitDatePlanUpdated).toHaveBeenCalledTimes(2);
    });

    it('cancel takes an optional reason key and rejects others', async () => {
      expect((await call('POST', `${BASE}/date-plan/${PLAN}/cancel`, {})).statusCode).toBe(200);
      expect(service.cancel).toHaveBeenLastCalledWith(ME, CONV, PLAN, undefined);

      for (const reasonKey of ['something_came_up', 'not_feeling_it', 'reschedule']) {
        const res = await call('POST', `${BASE}/date-plan/${PLAN}/cancel`, { reasonKey });
        expect(res.statusCode).toBe(200);
        expect(service.cancel).toHaveBeenLastCalledWith(ME, CONV, PLAN, reasonKey);
      }

      const bad = await call('POST', `${BASE}/date-plan/${PLAN}/cancel`, { reasonKey: 'rude' });
      expect(bad.statusCode).toBe(400);
    });

    it('a non-UUID plan id is 400', async () => {
      expect((await call('POST', `${BASE}/date-plan/nope/accept`)).statusCode).toBe(400);
    });
  });

  describe('push for the other participant (T-074)', () => {
    const body = { date: '2026-12-06', time: '19:30', place: 'Cafe Zuid' };
    const pushFor = (kind: string, actorId = ME) => ({
      conversationId: CONV,
      planId: PLAN,
      kind,
      actorId,
    });

    it.each([
      ['propose', 'POST', `${BASE}/date-plan`, body, 'proposed'],
      ['accept', 'POST', `${BASE}/date-plan/${PLAN}/accept`, undefined, 'accepted'],
      ['decline', 'POST', `${BASE}/date-plan/${PLAN}/decline`, undefined, 'declined'],
      ['cancel', 'POST', `${BASE}/date-plan/${PLAN}/cancel`, {}, 'cancelled'],
    ] as const)(
      'AC6: %s asks for one %s push, with the actor as the caller',
      async (_n, m, url, payload, kind) => {
        const res = await call(m, url, payload);

        expect(res.statusCode).toBeLessThan(300);
        expect(gateway.pushDatePlanChange).toHaveBeenCalledTimes(1);
        expect(gateway.pushDatePlanChange).toHaveBeenCalledWith(pushFor(kind));
      }
    );

    it('the actor is the one the service names, not the first participant', async () => {
      service.accept.mockResolvedValue({ ...change, participantIds: [ME, OTHER], actorId: OTHER });
      const res = await call('POST', `${BASE}/date-plan/${PLAN}/accept`);
      expect(gateway.pushDatePlanChange).toHaveBeenCalledWith(pushFor('accepted', OTHER));
      expect(res.json()).not.toHaveProperty('actorId');
    });

    it.each([
      ['rejects', () => gateway.pushDatePlanChange.mockRejectedValue(new Error('push down'))],
      [
        'throws',
        () =>
          gateway.pushDatePlanChange.mockImplementation(() => {
            throw new Error('push down');
          }),
      ],
    ])('AC10: when the push %s the action still returns its result', async (_n, arrange) => {
      const unhandled = jest.fn();
      process.on('unhandledRejection', unhandled);
      arrange();

      const res = await call('POST', `${BASE}/date-plan/${PLAN}/accept`);
      await new Promise((resolve) => setImmediate(resolve));
      process.off('unhandledRejection', unhandled);

      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ plan: planView, message: change.message });
      expect(unhandled).not.toHaveBeenCalled();
    });

    it('sends no push for a refused action, a check-in or a read', async () => {
      service.accept.mockRejectedValue(new NotFoundException());
      await call('POST', `${BASE}/date-plan/${PLAN}/accept`);
      service.setCheckIn.mockResolvedValue({ ...planView, checkIn: null });
      await call('PUT', `${BASE}/date-plan/${PLAN}/check-in`, { at: '2026-12-06T20:00:00Z' });
      service.getCurrentPlan.mockResolvedValue(null);
      await call('GET', `${BASE}/date-plan`);
      expect(gateway.pushDatePlanChange).not.toHaveBeenCalled();
    });
  });

  describe('check-in and read', () => {
    it('PUT validates the time; neither PUT nor DELETE emits a socket event (it is private)', async () => {
      service.setCheckIn.mockResolvedValue({ ...planView, checkIn: { at: 'x', sent: false } });
      service.removeCheckIn.mockResolvedValue({ ...planView, checkIn: null });

      const set = await call('PUT', `${BASE}/date-plan/${PLAN}/check-in`, {
        at: '2026-12-06T20:00:00Z',
      });
      expect(set.statusCode).toBe(200);
      expect(service.setCheckIn).toHaveBeenCalledWith(ME, CONV, PLAN, '2026-12-06T20:00:00Z');

      // a time without Z or +HH:MM would depend on the server zone
      for (const at of ['soon', '2026-12-06T20:00:00', '2026-12-06T20:00', '2026-12-06', '20:00']) {
        const bad = await call('PUT', `${BASE}/date-plan/${PLAN}/check-in`, { at });
        expect(bad.statusCode).toBe(400);
      }
      for (const at of [
        '2026-12-06T20:00:00+01:00',
        '2026-12-06T19:00:00.000Z',
        '2026-12-06T20:00-05:00',
      ]) {
        const ok = await call('PUT', `${BASE}/date-plan/${PLAN}/check-in`, { at });
        expect(ok.statusCode).toBe(200);
      }
      expect((await call('DELETE', `${BASE}/date-plan/${PLAN}/check-in`)).statusCode).toBe(200);
      expect(gateway.emitDatePlanUpdated).not.toHaveBeenCalled();
    });

    it('GET returns { plan } and null when there is none', async () => {
      service.getCurrentPlan.mockResolvedValueOnce(null).mockResolvedValueOnce(planView);
      expect((await call('GET', `${BASE}/date-plan`)).json()).toEqual({ plan: null });
      expect((await call('GET', `${BASE}/date-plan`)).json()).toEqual({ plan: planView });
      expect(service.getCurrentPlan).toHaveBeenCalledWith(ME, CONV);
    });
  });
});
