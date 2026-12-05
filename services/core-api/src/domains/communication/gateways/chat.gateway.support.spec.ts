import { HttpException } from '@nestjs/common';
import { CONVERSATION_UNAVAILABLE } from '../services/chat.service';
import {
  errorCode,
  extractToken,
  logSendFailure,
  messageOf,
  parseSendMessage,
} from './chat.gateway.support';

const CONVERSATION = '11111111-1111-4111-8111-111111111111';

describe('parseSendMessage', () => {
  it.each([null, undefined, 'text', 42, ['a']])(
    'rejects a non-object payload (%p)',
    async (bad) => {
      await expect(parseSendMessage(bad)).resolves.toEqual({ error: 'Invalid message' });
    }
  );

  it('returns the dto for a valid payload and strips unknown properties', async () => {
    const parsed = await parseSendMessage({
      conversationId: CONVERSATION,
      content: 'hi',
      extra: 'x',
    });
    expect('dto' in parsed).toBe(true);
    if ('dto' in parsed) {
      expect(parsed.dto.content).toBe('hi');
      expect(parsed.dto).not.toHaveProperty('extra');
    }
  });

  it('returns the validation messages for a bad payload', async () => {
    const parsed = await parseSendMessage({ conversationId: 'nope', content: 'hi' });
    expect('error' in parsed && parsed.error).toMatch(/conversationId/);
  });
});

describe('messageOf / errorCode', () => {
  it('reads a message, tolerating null and undefined', () => {
    expect(messageOf(new Error('boom'))).toBe('boom');
    expect(messageOf(null)).toBeUndefined();
    expect(messageOf(undefined)).toBeUndefined();
  });

  it('takes the code from an HttpException response, else the default', () => {
    const coded = new HttpException({ code: 'BLOCKED' }, 403);
    expect(errorCode(coded)).toBe('BLOCKED');
    expect(errorCode(new HttpException('plain', 400))).toBe(CONVERSATION_UNAVAILABLE);
    expect(errorCode(new Error('x'))).toBe(CONVERSATION_UNAVAILABLE);
    expect(errorCode(null)).toBe(CONVERSATION_UNAVAILABLE);
  });
});

describe('logSendFailure', () => {
  const logger = () => ({ warn: jest.fn(), error: jest.fn() });

  it('warns for an expected refusal (HttpException below 500)', () => {
    const log = logger();
    logSendFailure(log as never, new HttpException('blocked', 403));
    expect(log.warn).toHaveBeenCalledWith('Send message refused: blocked');
    expect(log.error).not.toHaveBeenCalled();
  });

  it('errors for a 500 or an unknown failure', () => {
    const log = logger();
    logSendFailure(log as never, new HttpException('db', 500));
    logSendFailure(log as never, new Error('crash'));
    expect(log.error).toHaveBeenCalledTimes(2);
    expect(log.error).toHaveBeenLastCalledWith('Send message error: crash');
    expect(log.warn).not.toHaveBeenCalled();
  });
});

describe('extractToken', () => {
  const client = (headers: Record<string, string>, query: Record<string, unknown>) =>
    ({ handshake: { headers, query } }) as never;

  it('prefers the Bearer header', () => {
    expect(extractToken(client({ authorization: 'Bearer abc' }, { token: 'q' }))).toBe('abc');
  });

  it('falls back to the token query parameter', () => {
    expect(extractToken(client({}, { token: 'q' }))).toBe('q');
  });

  it('returns null without a usable token', () => {
    expect(extractToken(client({ authorization: 'Basic x' }, {}))).toBeNull();
    expect(extractToken(client({}, { token: ['a', 'b'] }))).toBeNull();
  });
});
