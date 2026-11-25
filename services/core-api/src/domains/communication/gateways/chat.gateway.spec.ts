/**
 * Chat Gateway - safety enforcement tests
 *
 * A refused conversation (blocked / non-ACTIVE match) must emit an error event
 * to the sender and must never broadcast to the room.
 */

import { ForbiddenException } from '@nestjs/common';
import { ChatGateway, WS_EVENTS } from './chat.gateway';

describe('ChatGateway safety enforcement', () => {
  const chatService = {
    sendMessage: jest.fn(),
    getMessages: jest.fn(),
  };
  const jwtService = { verify: jest.fn() };
  const emitToRoom = jest.fn();
  let gateway: ChatGateway;
  let client: any;

  beforeEach(() => {
    jest.clearAllMocks();
    gateway = new ChatGateway(chatService as any, jwtService as any);
    (gateway as any).server = { to: jest.fn().mockReturnValue({ emit: emitToRoom }) };
    client = { userId: 'u1', emit: jest.fn(), join: jest.fn() };
  });

  it('send_message: emits error event and does not broadcast when refused', async () => {
    chatService.sendMessage.mockRejectedValue(
      new ForbiddenException('This conversation is no longer available'),
    );

    const result = await gateway.handleSendMessage(client, {
      conversationId: 'c1',
      content: 'hi',
    } as any);

    expect(result).toEqual({ error: 'This conversation is no longer available' });
    expect(client.emit).toHaveBeenCalledWith(
      WS_EVENTS.ERROR,
      expect.objectContaining({ message: 'This conversation is no longer available' }),
    );
    expect((gateway as any).server.to).not.toHaveBeenCalled();
    expect(emitToRoom).not.toHaveBeenCalled();
  });

  it('send_message: broadcasts when allowed', async () => {
    chatService.sendMessage.mockResolvedValue({ id: 'm1' });

    const result = await gateway.handleSendMessage(client, {
      conversationId: 'c1',
      content: 'hi',
    } as any);

    expect(result).toEqual({ success: true, message: { id: 'm1' } });
    expect(emitToRoom).toHaveBeenCalledWith(WS_EVENTS.NEW_MESSAGE, { id: 'm1' });
    expect(client.emit).not.toHaveBeenCalled();
  });

  it('join_conversation: emits error and does not join a refused conversation', async () => {
    chatService.getMessages.mockRejectedValue(new ForbiddenException('nope'));

    const result = await gateway.handleJoinConversation(client, { conversationId: 'c1' } as any);

    expect(result).toEqual({ error: 'Cannot join conversation' });
    expect(client.join).not.toHaveBeenCalled();
    expect(client.emit).toHaveBeenCalledWith(WS_EVENTS.ERROR, expect.any(Object));
  });
});
