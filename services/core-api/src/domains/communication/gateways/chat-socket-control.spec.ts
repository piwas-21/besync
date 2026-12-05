import { ChatSocketControl } from './chat-socket-control';
import { ACCOUNT_RESTRICTED, SESSION_REVOKED, WS_EVENTS } from './chat.gateway.support';

function build(conversationId: string | null = 'c1') {
  const emit = jest.fn();
  const disconnectSockets = jest.fn();
  const socketsLeave = jest.fn();
  const fetchSockets = jest.fn().mockResolvedValue([]);
  const local = {
    to: jest.fn(() => ({ emit })),
    in: jest.fn(() => ({ disconnectSockets, socketsLeave, fetchSockets })),
  };
  const server = { local, to: jest.fn(() => ({ emit })) };
  const logger = { warn: jest.fn(), log: jest.fn(), error: jest.fn() };
  const chat = { getConversationIdBetween: jest.fn().mockResolvedValue(conversationId) };
  const control = new ChatSocketControl(() => server as never, logger as never, chat as never);
  return {
    control,
    server,
    local,
    emit,
    disconnectSockets,
    socketsLeave,
    fetchSockets,
    logger,
    chat,
  };
}

describe('ChatSocketControl', () => {
  it('tells a restricted user why and closes every local socket', () => {
    const { control, local, emit, disconnectSockets } = build();
    control.disconnectUser('u1');
    expect(local.to).toHaveBeenCalledWith('user:u1');
    expect(emit).toHaveBeenCalledWith(WS_EVENTS.ERROR, {
      message: 'Account is not active',
      code: ACCOUNT_RESTRICTED,
    });
    expect(disconnectSockets).toHaveBeenCalledWith(true);
  });

  it('closes all sockets of a user when no session id is given', async () => {
    const { control, emit, disconnectSockets } = build();
    await control.disconnectSession('u1');
    expect(emit).toHaveBeenCalledWith(WS_EVENTS.ERROR, {
      message: 'Session has ended',
      code: SESSION_REVOKED,
    });
    expect(disconnectSockets).toHaveBeenCalledWith(true);
  });

  it('closes only the sockets of the ended session', async () => {
    const { control, fetchSockets } = build();
    const match = { data: { sid: 's1' }, emit: jest.fn(), disconnect: jest.fn() };
    const other = { data: { sid: 's2' }, emit: jest.fn(), disconnect: jest.fn() };
    fetchSockets.mockResolvedValue([match, other]);
    await control.disconnectSession('u1', 's1');
    expect(match.disconnect).toHaveBeenCalledWith(true);
    expect(other.disconnect).not.toHaveBeenCalled();
  });

  it('never throws when closing a session fails', async () => {
    const { control, fetchSockets, logger } = build();
    fetchSockets.mockRejectedValue(new Error('redis'));
    await expect(control.disconnectSession('u1', 's1')).resolves.toBeUndefined();
    expect(logger.warn).toHaveBeenCalled();
  });

  it('evicts both users from the conversation room after a block', async () => {
    const { control, local, socketsLeave, emit } = build('c9');
    await control.evictFromConversation('a', 'b');
    expect(local.in).toHaveBeenCalledWith('user:a');
    expect(local.in).toHaveBeenCalledWith('user:b');
    expect(socketsLeave).toHaveBeenCalledTimes(2);
    expect(socketsLeave).toHaveBeenCalledWith('conversation:c9');
    expect(emit).toHaveBeenCalledTimes(2);
  });

  it('does nothing when the pair has no conversation', async () => {
    const { control, socketsLeave } = build(null);
    await control.evictFromConversation('a', 'b');
    expect(socketsLeave).not.toHaveBeenCalled();
  });

  it('emits the closed and date plan events to the conversation and both users, never throwing', () => {
    const { control, server, emit, logger } = build();
    control.emitConversationClosed({ conversationId: 'c1', closedBy: 'a' } as never, 'b');
    expect(server.to).toHaveBeenCalledWith(['conversation:c1', 'user:b', 'user:a']);
    control.emitDatePlanUpdated({ conversationId: 'c1' } as never, ['a', 'b']);
    expect(server.to).toHaveBeenLastCalledWith(['conversation:c1', 'user:a', 'user:b']);
    emit.mockImplementation(() => {
      throw new Error('adapter down');
    });
    expect(() =>
      control.emitDatePlanUpdated({ conversationId: 'c1' } as never, ['a'])
    ).not.toThrow();
    expect(logger.warn).toHaveBeenCalled();
  });
});
