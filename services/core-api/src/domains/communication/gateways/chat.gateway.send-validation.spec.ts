/**
 * Chat Gateway - `send_message` payload validation (T-121 review).
 *
 * The global HTTP ValidationPipe does not reach gateways, and a client sends with an ack, so a
 * bad payload must answer the ack (`{ error, code: 'VALIDATION_FAILED' }`) and emit the `error`
 * event like every other handler failure, never reach the service.
 */

import { ChatGateway, VALIDATION_FAILED, WS_EVENTS } from './chat.gateway';
import { SessionEventsService } from '../../identity/services/session-events.service';
import { AppVersionPolicy } from '../../../common/app-version/app-version.policy';
import { SafetyEventsService } from '../../safety/services/safety-events.service';

const CONV = '44444444-4444-4444-8444-444444444444';
const ME = '11111111-1111-4111-8111-111111111111';
const UPLOAD = `voice/${ME}/chat-upload/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.m4a`;

describe('ChatGateway send_message validation', () => {
  const chatService = { sendMessage: jest.fn(), getPresencePeerIds: jest.fn() };
  const emit = jest.fn();
  const client = { userId: ME, emit } as never;
  let gateway: ChatGateway;
  let toRoom: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    gateway = new ChatGateway(
      chatService as never,
      {} as never,
      {} as never,
      new SafetyEventsService(),
      { notifyNewMessage: jest.fn().mockResolvedValue(undefined) } as never,
      {} as never,
      new SessionEventsService(),
      new AppVersionPolicy({})
    );
    toRoom = jest.fn().mockReturnValue({ emit: jest.fn() });
    Object.assign(gateway, {
      server: {
        to: toRoom,
        in: jest.fn().mockReturnValue({ fetchSockets: jest.fn().mockResolvedValue([]) }),
      },
    });
    chatService.sendMessage.mockResolvedValue({ id: 'm1' });
  });

  it.each([
    ['text over 2000 characters', { conversationId: CONV, content: 'x'.repeat(2001) }],
    ['non-string content', { conversationId: CONV, content: 42 }],
    ['empty content', { conversationId: CONV, content: '' }],
    ['a missing content', { conversationId: CONV }],
    ['a non-uuid conversation', { conversationId: 'c1', content: 'hi' }],
    [
      'a voice duration of 61',
      { conversationId: CONV, isVoiceNote: true, voiceKey: UPLOAD, voiceDurationSec: 61 },
    ],
    [
      'a malformed voice key',
      { conversationId: CONV, isVoiceNote: true, voiceKey: 'voice/x', voiceDurationSec: 5 },
    ],
    ['a null payload', null],
    ['a string payload', 'hello'],
  ])(
    'answers the ack with VALIDATION_FAILED for %s and never calls the service',
    async (_n, payload) => {
      const ack = (await gateway.handleSendMessage(client, payload)) as { error: string };

      expect(ack).toEqual({ error: expect.any(String), code: VALIDATION_FAILED });
      expect(ack.error.length).toBeGreaterThan(0);
      expect(emit).toHaveBeenCalledWith(
        WS_EVENTS.ERROR,
        expect.objectContaining({
          code: VALIDATION_FAILED,
          event: WS_EVENTS.SEND_MESSAGE,
          message: ack.error,
        })
      );
      expect(chatService.sendMessage).not.toHaveBeenCalled();
      expect(toRoom).not.toHaveBeenCalled();
    }
  );

  it('passes a valid text message to the service and acks success', async () => {
    const ack = await gateway.handleSendMessage(client, { conversationId: CONV, content: 'hi' });
    expect(ack).toEqual({ success: true, message: { id: 'm1' } });
    expect(chatService.sendMessage).toHaveBeenCalledWith(
      ME,
      expect.objectContaining({ conversationId: CONV, content: 'hi' })
    );
  });

  it('passes a valid voice message without content', async () => {
    const ack = (await gateway.handleSendMessage(client, {
      conversationId: CONV,
      isVoiceNote: true,
      voiceKey: UPLOAD,
      voiceDurationSec: 5,
    })) as { success?: boolean };
    expect(ack.success).toBe(true);
  });

  it('strips unknown properties before they reach the service', async () => {
    await gateway.handleSendMessage(client, { conversationId: CONV, content: 'hi', evil: 1 });
    expect(chatService.sendMessage.mock.calls[0]![1]).not.toHaveProperty('evil');
  });
});
