import { ChatPresence } from './chat-presence';
import { FETCH_SOCKETS_TIMEOUT_MS, WS_EVENTS } from './chat.gateway.support';

function build() {
  const emit = jest.fn();
  const fetchSockets = jest.fn().mockResolvedValue([]);
  const localFetch = jest.fn().mockResolvedValue([]);
  const server = {
    in: jest.fn(() => ({ fetchSockets })),
    to: jest.fn(() => ({ emit })),
    local: { in: jest.fn(() => ({ fetchSockets: localFetch })) },
  };
  const logger = { warn: jest.fn() };
  const chat = {
    getPresencePeerIds: jest.fn().mockResolvedValue([]),
    isAccountActive: jest.fn().mockResolvedValue(true),
  };
  const notifications = {
    notifyNewMessage: jest.fn().mockResolvedValue(undefined),
    notifyDatePlan: jest.fn().mockResolvedValue(undefined),
    notifyConversationClosed: jest.fn().mockResolvedValue(undefined),
  };
  const presence = new ChatPresence(
    () => server as never,
    logger as never,
    chat as never,
    notifications as never
  );
  return { presence, server, emit, fetchSockets, localFetch, logger, chat, notifications };
}

describe('ChatPresence', () => {
  afterEach(() => jest.useRealTimers());

  it('reports a user online when any socket is in their room', async () => {
    const { presence, fetchSockets } = build();
    fetchSockets.mockResolvedValue([{}]);
    await expect(presence.isUserOnline('u1')).resolves.toBe(true);
    fetchSockets.mockResolvedValue([]);
    await expect(presence.isUserOnline('u1')).resolves.toBe(false);
  });

  it('falls back to the local sockets when the cluster lookup fails', async () => {
    const { presence, fetchSockets, localFetch, logger } = build();
    fetchSockets.mockRejectedValue(new Error('redis'));
    localFetch.mockResolvedValue([{}]);
    await expect(presence.isUserOnline('u1')).resolves.toBe(true);
    expect(logger.warn).toHaveBeenCalled();
  });

  it('falls back to the local sockets after the lookup timeout', async () => {
    jest.useFakeTimers();
    const { presence, fetchSockets, localFetch } = build();
    fetchSockets.mockReturnValue(new Promise(() => undefined));
    localFetch.mockResolvedValue([]);
    const result = presence.fetchRoomSockets('user:u1');
    await jest.advanceTimersByTimeAsync(FETCH_SOCKETS_TIMEOUT_MS + 1);
    await expect(result).resolves.toEqual([]);
    expect(localFetch).toHaveBeenCalled();
  });

  it('broadcasts presence to peers only, and never with an empty room list', async () => {
    const { presence, chat, server, emit } = build();
    await presence.broadcastPresence('u1', WS_EVENTS.USER_ONLINE);
    expect(server.to).not.toHaveBeenCalled();
    chat.getPresencePeerIds.mockResolvedValue(['p1', 'p2']);
    await presence.broadcastPresence('u1', WS_EVENTS.USER_ONLINE);
    expect(server.to).toHaveBeenCalledWith(['user:p1', 'user:p2']);
    expect(emit).toHaveBeenCalledWith(WS_EVENTS.USER_ONLINE, { userId: 'u1' });
  });

  it('pushes a message with the users who are watching it right now', async () => {
    const { presence, fetchSockets, notifications } = build();
    fetchSockets.mockResolvedValue([
      { data: { foreground: true, userId: 'r1' } },
      { data: { foreground: false, userId: 'r2' } },
    ]);
    await presence.pushIfRecipientAway('c1', 's1');
    expect(notifications.notifyNewMessage).toHaveBeenCalledWith({
      conversationId: 'c1',
      senderId: 's1',
      presentUserIds: ['r1'],
    });
  });

  it('sends no push when the acting account is no longer active', async () => {
    const { presence, chat, notifications } = build();
    chat.isAccountActive.mockResolvedValue(false);
    await presence.pushDatePlanChange({
      conversationId: 'c1',
      planId: 'p1',
      kind: 'proposed' as never,
      actorId: 'a',
    });
    await presence.pushConversationClosed({ conversationId: 'c1', closedBy: 'a' });
    expect(notifications.notifyDatePlan).not.toHaveBeenCalled();
    expect(notifications.notifyConversationClosed).not.toHaveBeenCalled();
  });

  it('never throws when a push fails', async () => {
    const { presence, notifications, logger } = build();
    notifications.notifyConversationClosed.mockRejectedValue(new Error('expo'));
    await expect(
      presence.pushConversationClosed({ conversationId: 'c1', closedBy: 'a' })
    ).resolves.toBeUndefined();
    expect(logger.warn).toHaveBeenCalled();
  });
});
