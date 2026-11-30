/**
 * Chat Gateway - `send_message` payload validation (T-121 review).
 *
 * The global HTTP ValidationPipe does not reach gateways, so the handler's @MessageBody carries
 * its own pipe. Checked on the pipe itself and on its attachment to the handler.
 */

import 'reflect-metadata';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { WsException } from '@nestjs/websockets';
import { ChatGateway, SEND_MESSAGE_PIPE } from './chat.gateway';
import { SendMessageDto } from '../dto';

const CONV = '44444444-4444-4444-8444-444444444444';
const UPLOAD = '11111111-1111-4111-8111-111111111111';
const metadata = { type: 'body' as const, metatype: SendMessageDto };

const validate = (payload: unknown) => SEND_MESSAGE_PIPE.transform(payload, metadata);

describe('send_message validation pipe', () => {
  it('is attached to the @MessageBody of handleSendMessage', () => {
    const args = Reflect.getMetadata(
      ROUTE_ARGS_METADATA,
      ChatGateway,
      'handleSendMessage'
    ) as Record<string, { pipes?: unknown[] }>;
    expect(Object.values(args).some((a) => a.pipes?.includes(SEND_MESSAGE_PIPE))).toBe(true);
  });

  it('passes a valid text message', async () => {
    await expect(validate({ conversationId: CONV, content: 'hi' })).resolves.toMatchObject({
      content: 'hi',
    });
  });

  it('passes a valid voice message without content', async () => {
    await expect(
      validate({
        conversationId: CONV,
        isVoiceNote: true,
        voiceKey: `voice/${UPLOAD}/chat-upload/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.m4a`,
        voiceDurationSec: 5,
      })
    ).resolves.toBeDefined();
  });

  it.each([
    ['text over 2000 characters', { conversationId: CONV, content: 'x'.repeat(2001) }],
    ['non-string content', { conversationId: CONV, content: 42 }],
    ['empty content', { conversationId: CONV, content: '' }],
    ['a missing content', { conversationId: CONV }],
    ['a non-uuid conversation', { conversationId: 'c1', content: 'hi' }],
    [
      'a voice duration of 61',
      { conversationId: CONV, isVoiceNote: true, voiceKey: 'x', voiceDurationSec: 61 },
    ],
    [
      'a malformed voice key',
      { conversationId: CONV, isVoiceNote: true, voiceKey: 'voice/x', voiceDurationSec: 5 },
    ],
  ])('refuses %s with a VALIDATION_FAILED ws exception', async (_name, payload) => {
    const error = await validate(payload).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(WsException);
    expect((error as WsException).getError()).toMatchObject({ code: 'VALIDATION_FAILED' });
  });

  it('strips unknown properties', async () => {
    const result = (await validate({ conversationId: CONV, content: 'hi', evil: 1 })) as Record<
      string,
      unknown
    >;
    expect(result).not.toHaveProperty('evil');
  });
});
