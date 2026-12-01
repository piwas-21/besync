/**
 * Chat Gateway - safety enforcement tests
 *
 * A refused conversation (blocked / non-ACTIVE match or account) must emit an
 * error event with a stable code to the sender and never broadcast.
 */

import { ForbiddenException } from '@nestjs/common';
import {
  ACCOUNT_RESTRICTED,
  ChatGateway,
  FETCH_SOCKETS_TIMEOUT_MS,
  WS_EVENTS,
} from './chat.gateway';
import { SafetyEventsService } from '../../safety/services/safety-events.service';
import { SessionEventsService } from '../../identity/services/session-events.service';
import { AppVersionPolicy } from '../../../common/app-version/app-version.policy';

const C1 = '44444444-4444-4444-8444-444444444444';

const UNAVAILABLE = () =>
  new ForbiddenException({
    statusCode: 403,
    message: 'This conversation is no longer available',
    code: 'CONVERSATION_UNAVAILABLE',
  });

describe('ChatGateway safety enforcement', () => {
  const chatService = {
    sendMessage: jest.fn(),
    assertCanAccess: jest.fn(),
    isAccountActive: jest.fn(),
    getConversationIdBetween: jest.fn(),
    markAsRead: jest.fn(),
    getPresencePeerIds: jest.fn(),
  };
  const notifications = {
    notifyNewMessage: jest.fn(),
    notifyDatePlan: jest.fn(),
    notifyConversationClosed: jest.fn(),
  };
  const jwtService = { verify: jest.fn() };
  const blacklist = { isBlacklisted: jest.fn() };
  const authService = { isSessionCurrent: jest.fn() };
  const emitToRoom = jest.fn();
  let events: SafetyEventsService;
  let gateway: ChatGateway;
  let client: any;
  let server: any;

  beforeEach(() => {
    jest.clearAllMocks();
    chatService.getPresencePeerIds.mockResolvedValue([]);
    notifications.notifyNewMessage.mockResolvedValue(undefined);
    notifications.notifyDatePlan.mockResolvedValue(undefined);
    notifications.notifyConversationClosed.mockResolvedValue(undefined);
    authService.isSessionCurrent.mockResolvedValue(true);
    events = new SafetyEventsService();
    gateway = new ChatGateway(
      chatService as any,
      jwtService as any,
      blacklist as any,
      events,
      notifications as any,
      authService as any,
      new SessionEventsService(),
      new AppVersionPolicy({})
    );
    server = {
      to: jest.fn().mockReturnValue({ emit: emitToRoom }),
      in: jest.fn().mockReturnValue({
        socketsLeave: jest.fn(),
        disconnectSockets: jest.fn(),
        fetchSockets: jest.fn().mockResolvedValue([]),
      }),
    };
    // Bus-driven actions run on the instance's own sockets (`server.local`); same mock here
    server.local = server;
    (gateway as any).server = server;
    client = {
      id: 's1',
      userId: 'u1',
      data: {} as Record<string, unknown>,
      emit: jest.fn(),
      join: jest.fn(),
      disconnect: jest.fn(),
      handshake: { headers: { authorization: 'Bearer tok' }, query: {} },
      broadcast: { emit: jest.fn() },
      to: jest.fn().mockReturnValue({ emit: jest.fn() }),
    };
  });

  describe('handleConnection', () => {
    beforeEach(() => {
      client.userId = undefined;
      jwtService.verify.mockReturnValue({ sub: 'u1', jti: 'j1' });
      blacklist.isBlacklisted.mockResolvedValue(false);
      chatService.isAccountActive.mockResolvedValue(true);
    });

    it('rejects a suspended/banned user', async () => {
      chatService.isAccountActive.mockResolvedValue(false);
      await gateway.handleConnection(client);
      expect(client.disconnect).toHaveBeenCalled();
      expect(client.join).not.toHaveBeenCalled();
      expect(client.userId).toBeUndefined();
    });

    it('rejects a blacklisted token', async () => {
      blacklist.isBlacklisted.mockResolvedValue(true);
      await gateway.handleConnection(client);
      expect(client.disconnect).toHaveBeenCalled();
      expect(chatService.isAccountActive).not.toHaveBeenCalled();
    });

    it('accepts an active user', async () => {
      await gateway.handleConnection(client);
      expect(client.disconnect).not.toHaveBeenCalled();
      expect(client.userId).toBe('u1');
    });
  });

  it('send_message: emits error with code and does not broadcast when refused', async () => {
    chatService.sendMessage.mockRejectedValue(UNAVAILABLE());

    const result = await gateway.handleSendMessage(client, {
      conversationId: C1,
      content: 'hi',
    } as any);

    expect(result).toEqual({
      error: 'This conversation is no longer available',
      code: 'CONVERSATION_UNAVAILABLE',
    });
    expect(client.emit).toHaveBeenCalledWith(
      WS_EVENTS.ERROR,
      expect.objectContaining({ code: 'CONVERSATION_UNAVAILABLE' })
    );
    expect(server.to).not.toHaveBeenCalled();
    expect(emitToRoom).not.toHaveBeenCalled();
  });

  it('send_message: a send to a banned participant is refused (service rejects)', async () => {
    chatService.sendMessage.mockRejectedValue(UNAVAILABLE());
    const result: any = await gateway.handleSendMessage(client, {
      conversationId: C1,
      content: 'hi',
    } as any);
    expect(result.code).toBe('CONVERSATION_UNAVAILABLE');
    expect(emitToRoom).not.toHaveBeenCalled();
  });

  it('send_message: an expected refusal is logged at WARN, not ERROR', async () => {
    const warn = jest.spyOn(gateway['logger'], 'warn').mockImplementation(() => undefined);
    const error = jest.spyOn(gateway['logger'], 'error').mockImplementation(() => undefined);
    chatService.sendMessage.mockRejectedValue(UNAVAILABLE());

    await gateway.handleSendMessage(client, { conversationId: C1, content: 'hi' } as never);

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('refused'));
    expect(error).not.toHaveBeenCalled();
  });

  it('send_message: an unexpected failure is still logged at ERROR', async () => {
    const warn = jest.spyOn(gateway['logger'], 'warn').mockImplementation(() => undefined);
    const error = jest.spyOn(gateway['logger'], 'error').mockImplementation(() => undefined);
    chatService.sendMessage.mockRejectedValue(new Error('database exploded'));

    const result = (await gateway.handleSendMessage(client, {
      conversationId: C1,
      content: 'hi',
    } as never)) as { error?: string };

    expect(result.error).toBe('database exploded');
    expect(error).toHaveBeenCalledWith(expect.stringContaining('database exploded'));
    expect(warn).not.toHaveBeenCalled();
  });

  it('send_message: broadcasts when allowed', async () => {
    chatService.sendMessage.mockResolvedValue({ id: 'm1' });

    const result = await gateway.handleSendMessage(client, {
      conversationId: C1,
      content: 'hi',
    } as any);

    expect(result).toEqual({ success: true, message: { id: 'm1' } });
    expect(emitToRoom).toHaveBeenCalledWith(WS_EVENTS.NEW_MESSAGE, { id: 'm1' });
    expect(client.emit).not.toHaveBeenCalled();
  });

  describe('push notification for a date-plan change (T-074)', () => {
    const inRoom = (sockets: { userId?: unknown; foreground?: unknown }[]) =>
      server.in.mockReturnValue({
        fetchSockets: jest.fn().mockResolvedValue(sockets.map((data) => ({ data }))),
      });
    const event = { conversationId: C1, planId: 'p1', kind: 'proposed', actorId: 'u1' } as const;

    beforeEach(() => {
      chatService.isAccountActive.mockResolvedValue(true);
    });

    it('AC7: passes the users with a foreground socket in the conversation room as present', async () => {
      inRoom([
        { userId: 'u1', foreground: true },
        { userId: 'u2', foreground: true },
      ]);

      await gateway.pushDatePlanChange(event);

      expect(server.in).toHaveBeenCalledWith(`conversation:${C1}`);
      expect(notifications.notifyDatePlan).toHaveBeenCalledWith({
        ...event,
        presentUserIds: ['u1', 'u2'],
      });
    });

    it('AC7: a recipient in the room but not foreground, or not connected, is not present', async () => {
      inRoom([
        { userId: 'u1', foreground: true },
        { userId: 'u2', foreground: false },
      ]);
      await gateway.pushDatePlanChange(event);
      expect(notifications.notifyDatePlan).toHaveBeenLastCalledWith(
        expect.objectContaining({ presentUserIds: ['u1'] })
      );

      inRoom([]);
      await gateway.pushDatePlanChange(event);
      expect(notifications.notifyDatePlan).toHaveBeenLastCalledWith(
        expect.objectContaining({ presentUserIds: [] })
      );
    });

    it('AC8: an actor who is no longer ACTIVE triggers nothing', async () => {
      chatService.isAccountActive.mockResolvedValue(false);
      inRoom([]);

      await gateway.pushDatePlanChange(event);

      expect(chatService.isAccountActive).toHaveBeenCalledWith('u1');
      expect(notifications.notifyDatePlan).not.toHaveBeenCalled();
    });

    it('AC10: never throws, whatever fails', async () => {
      inRoom([]);
      notifications.notifyDatePlan.mockRejectedValue(new Error('push failed'));
      await expect(gateway.pushDatePlanChange(event)).resolves.toBeUndefined();

      chatService.isAccountActive.mockRejectedValue(new Error('db down'));
      await expect(gateway.pushDatePlanChange(event)).resolves.toBeUndefined();
    });
  });

  describe('push notification for a kind close (T-200)', () => {
    const inRoom = (sockets: { userId?: unknown; foreground?: unknown }[]) =>
      server.in.mockReturnValue({
        fetchSockets: jest.fn().mockResolvedValue(sockets.map((data) => ({ data }))),
      });
    const event = { conversationId: C1, closedBy: 'u1' };

    beforeEach(() => {
      chatService.isAccountActive.mockResolvedValue(true);
    });

    it('passes the users with a foreground socket in the room as present', async () => {
      inRoom([
        { userId: 'u2', foreground: true },
        { userId: 'u1', foreground: false },
      ]);
      await gateway.pushConversationClosed(event);
      expect(server.in).toHaveBeenCalledWith(`conversation:${C1}`);
      expect(notifications.notifyConversationClosed).toHaveBeenCalledWith({
        ...event,
        presentUserIds: ['u2'],
      });
    });

    it('an actor who is no longer ACTIVE triggers nothing', async () => {
      chatService.isAccountActive.mockResolvedValue(false);
      inRoom([]);
      await gateway.pushConversationClosed(event);
      expect(chatService.isAccountActive).toHaveBeenCalledWith('u1');
      expect(notifications.notifyConversationClosed).not.toHaveBeenCalled();
    });

    it('never throws, whatever fails', async () => {
      inRoom([]);
      notifications.notifyConversationClosed.mockRejectedValue(new Error('push failed'));
      await expect(gateway.pushConversationClosed(event)).resolves.toBeUndefined();
      chatService.isAccountActive.mockRejectedValue(new Error('db down'));
      await expect(gateway.pushConversationClosed(event)).resolves.toBeUndefined();
    });
  });

  describe('push notification for a new message', () => {
    const flush = () => new Promise((r) => setImmediate(r));
    // Sockets in the conversation room, as fetchSockets() returns them.
    const inRoom = (sockets: { userId?: unknown; foreground?: unknown }[]) =>
      server.in.mockReturnValue({
        fetchSockets: jest.fn().mockResolvedValue(sockets.map((data) => ({ data }))),
      });

    beforeEach(() => {
      chatService.isAccountActive.mockResolvedValue(true);
    });

    it('does not push when the sender is no longer ACTIVE', async () => {
      chatService.sendMessage.mockResolvedValue({ id: 'm1' });
      chatService.isAccountActive.mockResolvedValue(false);
      inRoom([{ userId: 'u1', foreground: true }]);

      const result = await gateway.handleSendMessage(client, {
        conversationId: C1,
        content: 'hi',
      } as any);
      await flush();

      expect(result).toEqual({ success: true, message: { id: 'm1' } });
      expect(chatService.isAccountActive).toHaveBeenCalledWith('u1');
      expect(notifications.notifyNewMessage).not.toHaveBeenCalled();
    });

    it('counts a user as present only for sockets in the room with foreground === true', async () => {
      chatService.sendMessage.mockResolvedValue({ id: 'm1' });
      inRoom([
        { userId: 'u1', foreground: true },
        { userId: 'u2', foreground: true },
      ]);

      await gateway.handleSendMessage(client, { conversationId: C1, content: 'hi' } as any);
      await flush();

      expect(server.in).toHaveBeenCalledWith(`conversation:${C1}`);
      expect(notifications.notifyNewMessage).toHaveBeenCalledWith({
        conversationId: C1,
        senderId: 'u1',
        presentUserIds: ['u1', 'u2'],
      });
    });

    it('a recipient in the room with foreground false is NOT present (push is sent)', async () => {
      chatService.sendMessage.mockResolvedValue({ id: 'm1' });
      inRoom([
        { userId: 'u1', foreground: true },
        { userId: 'u2', foreground: false },
      ]);

      await gateway.handleSendMessage(client, { conversationId: C1, content: 'hi' } as any);
      await flush();

      expect(notifications.notifyNewMessage).toHaveBeenCalledWith(
        expect.objectContaining({ presentUserIds: ['u1'] })
      );
    });

    it('foreground defaults to false after connect, so a joined recipient is still pushed', async () => {
      // Real connect flow for the recipient's socket
      const recipient: any = { ...client, id: 's2', userId: undefined, data: {} };
      jwtService.verify.mockReturnValue({ sub: 'u2', jti: 'j2' });
      blacklist.isBlacklisted.mockResolvedValue(false);
      await gateway.handleConnection(recipient);
      expect(recipient.data).toMatchObject({ userId: 'u2', foreground: false });

      chatService.sendMessage.mockResolvedValue({ id: 'm1' });
      inRoom([recipient.data, { userId: 'u1', foreground: true }]);
      await gateway.handleSendMessage(client, { conversationId: C1, content: 'hi' } as any);
      await flush();

      expect(notifications.notifyNewMessage).toHaveBeenCalledWith(
        expect.objectContaining({ presentUserIds: ['u1'] })
      );
    });

    it('ignores sockets without a user id and non-boolean foreground values', async () => {
      chatService.sendMessage.mockResolvedValue({ id: 'm1' });
      inRoom([
        { userId: 'u1', foreground: true },
        { foreground: true },
        { userId: 'u3', foreground: 'true' },
      ]);

      await gateway.handleSendMessage(client, { conversationId: C1, content: 'hi' } as any);
      await flush();

      expect(notifications.notifyNewMessage).toHaveBeenCalledWith(
        expect.objectContaining({ presentUserIds: ['u1'] })
      );
    });

    describe('foreground carried by join_conversation (auth race)', () => {
      // The recipient's socket, still authenticating: userId is not set yet.
      const connecting = (): any => ({ ...client, id: 's2', userId: undefined, data: {} });

      const connect = async (socket: any) => {
        jwtService.verify.mockReturnValue({ sub: 'u2', jti: 'j2' });
        blacklist.isBlacklisted.mockResolvedValue(false);
        chatService.isAccountActive.mockResolvedValue(true);
        await gateway.handleConnection(socket);
      };

      const sendFromU1 = async (recipient: any) => {
        chatService.sendMessage.mockResolvedValue({ id: 'm1' });
        inRoom([recipient.data, { userId: 'u1', foreground: true }]);
        await gateway.handleSendMessage(client, { conversationId: C1, content: 'hi' } as any);
        await flush();
      };

      it('app_state before auth is rejected; a later join with foreground:true suppresses the push', async () => {
        const recipient = connecting();

        expect(gateway.handleAppState(recipient, { foreground: true })).toEqual({
          error: 'Not authenticated',
        });
        await connect(recipient);
        expect(recipient.data.foreground).toBe(false); // lost, as the race would have it

        chatService.assertCanAccess.mockResolvedValue(undefined);
        await gateway.handleJoinConversation(recipient, {
          conversationId: C1,
          foreground: true,
        } as any);
        expect(recipient.join).toHaveBeenCalledWith(`conversation:${C1}`);
        expect(recipient.data.foreground).toBe(true);

        await sendFromU1(recipient);

        expect(notifications.notifyNewMessage).toHaveBeenCalledWith(
          expect.objectContaining({ presentUserIds: ['u2', 'u1'] })
        );
      });

      it('a join with foreground:false leaves the recipient away, so the push is sent', async () => {
        const recipient = connecting();
        await connect(recipient);

        chatService.assertCanAccess.mockResolvedValue(undefined);
        await gateway.handleJoinConversation(recipient, {
          conversationId: C1,
          foreground: false,
        } as any);
        expect(recipient.data.foreground).toBe(false);

        await sendFromU1(recipient);

        expect(notifications.notifyNewMessage).toHaveBeenCalledWith(
          expect.objectContaining({ presentUserIds: ['u1'] })
        );
      });

      it('a join without foreground keeps the stored value', async () => {
        const recipient = connecting();
        await connect(recipient);
        gateway.handleAppState(recipient, { foreground: true });

        chatService.assertCanAccess.mockResolvedValue(undefined);
        await gateway.handleJoinConversation(recipient, { conversationId: C1 } as any);

        expect(recipient.data.foreground).toBe(true);
      });

      it('a refused join does not change foreground', async () => {
        const recipient = connecting();
        await connect(recipient);
        chatService.assertCanAccess.mockRejectedValue(UNAVAILABLE());

        await gateway.handleJoinConversation(recipient, {
          conversationId: C1,
          foreground: true,
        } as any);

        expect(recipient.data.foreground).toBe(false);
      });

      it('handleConnection never overwrites a foreground value that is already set', async () => {
        const recipient = connecting();
        recipient.data.foreground = true; // set by a handler while connection checks were awaiting

        await connect(recipient);

        expect(recipient.data.foreground).toBe(true);
      });
    });

    describe('app_state', () => {
      it('stores the foreground flag on the socket', () => {
        expect(gateway.handleAppState(client, { foreground: true })).toEqual({ success: true });
        expect(client.data.foreground).toBe(true);
        expect(gateway.handleAppState(client, { foreground: false })).toEqual({ success: true });
        expect(client.data.foreground).toBe(false);
      });

      it.each([[undefined], [{}], [{ foreground: 'yes' }], [{ foreground: 1 }], [null]])(
        'rejects %j and leaves the flag alone',
        (payload) => {
          client.data.foreground = false;
          expect(gateway.handleAppState(client, payload as any)).toEqual({
            error: 'foreground must be a boolean',
          });
          expect(client.data.foreground).toBe(false);
        }
      );

      it('ignores an unauthenticated socket', () => {
        client.userId = undefined;
        expect(gateway.handleAppState(client, { foreground: true })).toEqual({
          error: 'Not authenticated',
        });
        expect(client.data.foreground).toBeUndefined();
      });
    });

    it('a failing push never breaks the sent message', async () => {
      chatService.sendMessage.mockResolvedValue({ id: 'm1' });
      server.in.mockReturnValue({
        fetchSockets: jest.fn().mockRejectedValue(new Error('adapter down')),
      });
      notifications.notifyNewMessage.mockRejectedValue(new Error('expo down'));

      const result = await gateway.handleSendMessage(client, {
        conversationId: C1,
        content: 'hi',
      } as any);
      await flush();

      expect(result).toEqual({ success: true, message: { id: 'm1' } });
      expect(client.emit).not.toHaveBeenCalled();
    });

    it('does not push when the message was refused', async () => {
      chatService.sendMessage.mockRejectedValue(UNAVAILABLE());

      await gateway.handleSendMessage(client, { conversationId: C1, content: 'hi' } as any);
      await flush();

      expect(notifications.notifyNewMessage).not.toHaveBeenCalled();
    });

    it('stores the user id on socket.data at connection (so fetchSockets can read it)', async () => {
      client.userId = undefined;
      jwtService.verify.mockReturnValue({ sub: 'u1', jti: 'j1' });
      blacklist.isBlacklisted.mockResolvedValue(false);
      chatService.isAccountActive.mockResolvedValue(true);

      await gateway.handleConnection(client);

      expect(client.data.userId).toBe('u1');
    });
  });

  it('join_conversation: refuses with code and does not join', async () => {
    chatService.assertCanAccess.mockRejectedValue(UNAVAILABLE());

    const result = await gateway.handleJoinConversation(client, { conversationId: C1 } as any);

    expect(result).toEqual({ error: 'Cannot join conversation', code: 'CONVERSATION_UNAVAILABLE' });
    expect(client.join).not.toHaveBeenCalled();
    expect(client.emit).toHaveBeenCalledWith(WS_EVENTS.ERROR, expect.any(Object));
  });

  describe('typing', () => {
    it('does not broadcast when the conversation is closed or not a member', async () => {
      chatService.assertCanAccess.mockRejectedValue(UNAVAILABLE());
      const result = await gateway.handleTyping(client, {
        conversationId: C1,
        isTyping: true,
      } as any);
      expect(result).toMatchObject({ code: 'CONVERSATION_UNAVAILABLE' });
      expect(client.to).not.toHaveBeenCalled();
    });

    it('broadcasts when allowed', async () => {
      chatService.assertCanAccess.mockResolvedValue(undefined);
      const result = await gateway.handleTyping(client, {
        conversationId: C1,
        isTyping: true,
      } as any);
      expect(result).toEqual({ success: true });
      expect(client.to).toHaveBeenCalledWith(`conversation:${C1}`);
    });
  });

  it('a block event removes both users from the conversation room', async () => {
    chatService.getConversationIdBetween.mockResolvedValue(C1);
    const leave = jest.fn();
    server.in.mockReturnValue({ socketsLeave: leave });
    gateway.afterInit();

    events.emitUserBlocked({ blockerUserId: 'u1', blockedUserId: 'u2' });
    await new Promise((r) => setImmediate(r));

    expect(server.in).toHaveBeenCalledWith('user:u1');
    expect(server.in).toHaveBeenCalledWith('user:u2');
    expect(leave).toHaveBeenCalledTimes(2);
    expect(leave).toHaveBeenCalledWith(`conversation:${C1}`);
  });

  describe('mark_read', () => {
    const receipt = { conversationId: C1, messageId: 'm1', readerId: 'u1' };

    it('sends message_read to the sender and the conversation room, without leaking senderId', async () => {
      chatService.markAsRead.mockResolvedValue({ ...receipt, senderId: 'u2' });

      const result = await gateway.handleMarkRead(client, { messageId: 'm1' } as any);

      expect(result).toEqual({ success: true });
      expect(chatService.markAsRead).toHaveBeenCalledWith('u1', 'm1');
      // one emit to both rooms: a socket in both gets it once
      expect(server.to).toHaveBeenCalledTimes(1);
      expect(server.to).toHaveBeenCalledWith(['user:u2', `conversation:${C1}`]);
      expect(emitToRoom).toHaveBeenCalledTimes(1);
      expect(emitToRoom).toHaveBeenCalledWith(WS_EVENTS.MESSAGE_READ, receipt);
    });

    it('does not re-notify when the message was already read (service returns null)', async () => {
      chatService.markAsRead.mockResolvedValue(null);

      await gateway.handleMarkRead(client, { messageId: 'm1' } as any);
      await gateway.handleMarkRead(client, { messageId: 'm1' } as any);

      expect(server.to).not.toHaveBeenCalled();
      expect(emitToRoom).not.toHaveBeenCalled();
    });

    it('does not broadcast when nothing was marked (own message)', async () => {
      chatService.markAsRead.mockResolvedValue(null);

      const result = await gateway.handleMarkRead(client, { messageId: 'm1' } as any);

      expect(result).toEqual({ success: true });
      expect(emitToRoom).not.toHaveBeenCalled();
    });

    it('refusals carry the stable code, emit an error and never broadcast', async () => {
      chatService.markAsRead.mockRejectedValue(UNAVAILABLE());

      const result = await gateway.handleMarkRead(client, { messageId: 'm1' } as any);

      expect(result).toEqual({
        error: 'This conversation is no longer available',
        code: 'CONVERSATION_UNAVAILABLE',
      });
      expect(client.emit).toHaveBeenCalledWith(
        WS_EVENTS.ERROR,
        expect.objectContaining({ code: 'CONVERSATION_UNAVAILABLE', event: WS_EVENTS.MARK_READ })
      );
      expect(emitToRoom).not.toHaveBeenCalled();
    });

    it('a plain error (e.g. message not found) also gets the stable code', async () => {
      chatService.markAsRead.mockRejectedValue(new Error('Message not found'));

      const result = await gateway.handleMarkRead(client, { messageId: 'm1' } as any);

      expect(result).toEqual({ error: 'Message not found', code: 'CONVERSATION_UNAVAILABLE' });
    });
  });

  describe('presence', () => {
    const flush = () => new Promise((r) => setImmediate(r));

    beforeEach(() => {
      client.userId = undefined;
      jwtService.verify.mockReturnValue({ sub: 'u1', jti: 'j1' });
      blacklist.isBlacklisted.mockResolvedValue(false);
      chatService.isAccountActive.mockResolvedValue(true);
    });

    it('online goes only to the active, unblocked matches, never to everyone', async () => {
      chatService.getPresencePeerIds.mockResolvedValue(['p1', 'p2']);

      await gateway.handleConnection(client);
      await flush();

      expect(chatService.getPresencePeerIds).toHaveBeenCalledWith('u1');
      expect(server.to).toHaveBeenCalledWith(['user:p1', 'user:p2']);
      expect(emitToRoom).toHaveBeenCalledWith(WS_EVENTS.USER_ONLINE, { userId: 'u1' });
      expect(client.broadcast.emit).not.toHaveBeenCalled();
    });

    it('sends nothing when the user has no eligible matches (an empty room list would reach everyone)', async () => {
      chatService.getPresencePeerIds.mockResolvedValue([]);

      await gateway.handleConnection(client);
      await flush();

      expect(server.to).not.toHaveBeenCalled();
      expect(client.broadcast.emit).not.toHaveBeenCalled();
    });

    it('offline is sent to the same audience once the last socket closes', async () => {
      chatService.getPresencePeerIds.mockResolvedValue(['p1']);
      await gateway.handleConnection(client);
      await flush();
      jest.clearAllMocks();
      chatService.getPresencePeerIds.mockResolvedValue(['p1']);

      gateway.handleDisconnect(client);
      await flush();

      expect(server.to).toHaveBeenCalledWith(['user:p1']);
      expect(emitToRoom).toHaveBeenCalledWith(WS_EVENTS.USER_OFFLINE, { userId: 'u1' });
      expect(client.broadcast.emit).not.toHaveBeenCalled();
    });

    it('a second open socket keeps the user online (no offline event)', async () => {
      chatService.getPresencePeerIds.mockResolvedValue(['p1']);
      const second = { ...client, id: 's2', userId: undefined };
      await gateway.handleConnection(client);
      await gateway.handleConnection(second);
      await flush();
      jest.clearAllMocks();
      // the closing socket has left its rooms; the other device (on any instance) is still in `user:u1`
      const inRoom = server.in();
      inRoom.fetchSockets.mockResolvedValue([{ data: { userId: 'u1' } }]);
      server.in.mockClear();

      await gateway.handleDisconnect(client);
      await flush();

      expect(server.in).toHaveBeenCalledWith('user:u1');
      expect(emitToRoom).not.toHaveBeenCalled();
    });

    it('presence is read from the user room through the adapter, not from a per-process registry', async () => {
      await gateway.handleConnection(client);

      await gateway.handleDisconnect(client);

      expect(server.in).toHaveBeenCalledWith('user:u1');
      expect((gateway as any).connectedUsers).toBeUndefined();
    });

    it('isUserOnline: true while any socket (on any instance) is in the user room, false when none', async () => {
      const inRoom = server.in();
      inRoom.fetchSockets.mockResolvedValue([{ data: { userId: 'u1' } }]);
      await expect(gateway.isUserOnline('u1')).resolves.toBe(true);

      inRoom.fetchSockets.mockResolvedValue([]);
      await expect(gateway.isUserOnline('u1')).resolves.toBe(false);
    });

    it('when the online lookup fails the user stays online: no wrong offline event', async () => {
      chatService.getPresencePeerIds.mockResolvedValue(['p1']);
      await gateway.handleConnection(client);
      await flush();
      jest.clearAllMocks();
      server.in().fetchSockets.mockRejectedValue(new Error('adapter down'));

      await gateway.handleDisconnect(client);
      await flush();

      expect(emitToRoom).not.toHaveBeenCalled();
    });

    it('a presence lookup failure never breaks the connection', async () => {
      chatService.getPresencePeerIds.mockRejectedValue(new Error('db down'));

      await gateway.handleConnection(client);
      await flush();

      expect(client.disconnect).not.toHaveBeenCalled();
      expect(client.userId).toBe('u1');
    });
  });

  describe('admin suspend / ban', () => {
    it('closes every open socket of the restricted user and tells them why', () => {
      const disconnectSockets = jest.fn();
      server.in.mockReturnValue({ socketsLeave: jest.fn(), disconnectSockets });
      gateway.afterInit();

      events.emitUserRestricted({ userId: 'u9', status: 'BANNED' });

      expect(server.to).toHaveBeenCalledWith('user:u9');
      expect(emitToRoom).toHaveBeenCalledWith(
        WS_EVENTS.ERROR,
        expect.objectContaining({ code: ACCOUNT_RESTRICTED })
      );
      expect(server.in).toHaveBeenCalledWith('user:u9');
      expect(disconnectSockets).toHaveBeenCalledWith(true);
    });

    it('does not touch other users', () => {
      gateway.afterInit();

      events.emitUserRestricted({ userId: 'u9', status: 'SUSPENDED' });

      expect(server.in).not.toHaveBeenCalledWith('user:u1');
    });
  });

  // Redis down: the cluster-wide fetchSockets waits for answers that never come. It must not
  // hang presence or the push check; both use this instance's own sockets after a short timeout.
  describe('cluster-wide socket lookup while Redis is down', () => {
    const flush = () => new Promise((r) => setImmediate(r));
    let localRoom: { fetchSockets: jest.Mock };

    beforeEach(() => {
      jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] });
      chatService.isAccountActive.mockResolvedValue(true);
      // cluster-wide lookup never answers; the local one does
      server.in.mockReturnValue({ fetchSockets: jest.fn(() => new Promise(() => undefined)) });
      localRoom = { fetchSockets: jest.fn().mockResolvedValue([]) };
      server.local = { to: server.to, in: jest.fn().mockReturnValue(localRoom) };
      jest.spyOn((gateway as any).logger, 'warn').mockImplementation(() => undefined);
    });
    afterEach(() => jest.useRealTimers());

    it('the push for a message still goes out (to a same-instance recipient who is away)', async () => {
      chatService.sendMessage.mockResolvedValue({ id: 'm1' });
      localRoom.fetchSockets.mockResolvedValue([{ data: { userId: 'u1', foreground: true } }]);

      await gateway.handleSendMessage(client, { conversationId: C1, content: 'hi' } as any);
      await flush();
      expect(notifications.notifyNewMessage).not.toHaveBeenCalled(); // still waiting
      jest.advanceTimersByTime(FETCH_SOCKETS_TIMEOUT_MS);
      await flush();

      expect(server.local.in).toHaveBeenCalledWith(`conversation:${C1}`);
      expect(notifications.notifyNewMessage).toHaveBeenCalledWith({
        conversationId: C1,
        senderId: 'u1',
        presentUserIds: ['u1'],
      });
    });

    it('presence: the offline event is still emitted after the timeout when no local socket is left', async () => {
      chatService.getPresencePeerIds.mockResolvedValue(['p1']);
      client.userId = 'u1';

      const closing = gateway.handleDisconnect(client);
      jest.advanceTimersByTime(FETCH_SOCKETS_TIMEOUT_MS);
      await closing;
      await flush();

      expect(server.local.in).toHaveBeenCalledWith('user:u1');
      expect(emitToRoom).toHaveBeenCalledWith(WS_EVENTS.USER_OFFLINE, { userId: 'u1' });
    });

    it('presence: another local device keeps the user online', async () => {
      localRoom.fetchSockets.mockResolvedValue([{ data: { userId: 'u1' } }]);
      client.userId = 'u1';

      const closing = gateway.handleDisconnect(client);
      jest.advanceTimersByTime(FETCH_SOCKETS_TIMEOUT_MS);
      await closing;
      await flush();

      expect(emitToRoom).not.toHaveBeenCalled();
    });

    it('an adapter error (not just a hang) falls back to the local sockets at once', async () => {
      server.in.mockReturnValue({
        fetchSockets: jest.fn().mockRejectedValue(new Error('Redis closed')),
      });

      await expect(gateway.isUserOnline('u1')).resolves.toBe(false);
      expect(server.local.in).toHaveBeenCalledWith('user:u1');
    });

    it('does not leave a timer behind when the lookup answers in time', async () => {
      server.in.mockReturnValue({ fetchSockets: jest.fn().mockResolvedValue([{ data: {} }]) });

      await expect(gateway.isUserOnline('u1')).resolves.toBe(true);

      expect(jest.getTimerCount()).toBe(0);
    });
  });
  describe('emitDatePlanUpdated (T-071)', () => {
    it('sends date_plan_updated to the conversation room and both users', () => {
      const payload = { conversationId: C1, plan: { id: 'p1' } as never };

      gateway.emitDatePlanUpdated(payload, ['u1', 'u2']);

      expect(server.to).toHaveBeenCalledWith([`conversation:${C1}`, 'user:u1', 'user:u2']);
      expect(emitToRoom).toHaveBeenCalledWith('date_plan_updated', payload);
    });

    it('never throws when the socket server fails', () => {
      server.to.mockImplementation(() => {
        throw new Error('adapter down');
      });
      expect(() =>
        gateway.emitDatePlanUpdated({ conversationId: C1, plan: {} as never }, ['u1'])
      ).not.toThrow();
    });
  });
});
