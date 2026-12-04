import { AppState } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';

const JOIN = 'join_conversation';

const mockSocket = {
  connected: true,
  on: jest.fn(),
  off: jest.fn(),
  emit: jest.fn(),
  connect: jest.fn(),
};
const mockEmitWithAck = jest.fn();
const mockGetChatSocket = jest.fn();
const order: string[] = [];

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ addListener: () => () => undefined }),
}));
jest.mock('../../api', () => ({
  chatApi: { getMessages: jest.fn() },
}));
jest.mock('../../services/chatSocket', () => ({
  WS_EVENTS: {
    JOIN_CONVERSATION: 'join_conversation',
    LEAVE_CONVERSATION: 'leave_conversation',
    APP_STATE: 'app_state',
    NEW_MESSAGE: 'new_message',
    USER_TYPING: 'user_typing',
    ERROR: 'error',
    MARK_READ: 'mark_read',
    SEND_MESSAGE: 'send_message',
    TYPING: 'typing',
    CONVERSATION_CLOSED: 'conversation_closed',
    DATE_PLAN_UPDATED: 'date_plan_updated',
  },
  SocketAckError: class SocketAckError extends Error {
    code?: string;
  },
  getChatSocket: (...args: unknown[]) => mockGetChatSocket(...args),
  disconnectChatSocket: jest.fn(),
  emitWithAck: (...args: unknown[]) => mockEmitWithAck(...args),
}));

import { useChatThread } from '../useChatThread';

const advance = (ms: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });

let appStateHandler: ((state: string) => void) | undefined;
let unhandled: unknown[] = [];
const onUnhandled = (reason: unknown) => {
  unhandled.push(reason);
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  order.length = 0;
  unhandled = [];
  process.on('unhandledRejection', onUnhandled);
  appStateHandler = undefined;
  Object.defineProperty(AppState, 'currentState', {
    value: 'active',
    configurable: true,
    writable: true,
  });
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((
    _: string,
    h: (s: string) => void
  ) => {
    appStateHandler = h;
    return { remove: jest.fn() };
  }) as unknown as typeof AppState.addEventListener);
  mockGetChatSocket.mockResolvedValue(mockSocket);
  mockEmitWithAck.mockImplementation((_sock: unknown, event: string) => {
    order.push(`emit:${event}`);
    return Promise.resolve({});
  });
  const { chatApi } = jest.requireMock('../../api');
  chatApi.getMessages.mockImplementation(() => {
    order.push('history');
    return Promise.reject(new Error('history down'));
  });
});

afterEach(() => {
  process.off('unhandledRejection', onUnhandled);
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const settle = async () => {
  // Several turns so promise chains (and any unhandled-rejection report) can run.
  await advance(0);
  await advance(0);
  await advance(0);
};

describe('useChatThread floating promises', () => {
  it('keeps the emit order and handles a failing history load', async () => {
    const { result } = renderHook(() => useChatThread('conv-1', 'me'));
    await settle();

    const joinIndex = order.indexOf(`emit:${JOIN}`);
    expect(joinIndex).toBeGreaterThanOrEqual(0);
    expect(order).toEqual(['history', 'emit:app_state', 'emit:join_conversation']);
    expect(result.current.error).not.toBeNull();
    expect(unhandled).toEqual([]);
  });

  it('goes offline without an unhandled rejection when the shared socket cannot be built', async () => {
    mockGetChatSocket.mockRejectedValue(new Error('no token'));
    const { result } = renderHook(() => useChatThread('conv-1', 'me'));
    await settle();

    expect(result.current.status).toBe('offline');
    expect(mockEmitWithAck).not.toHaveBeenCalled();
    expect(unhandled).toEqual([]);
  });

  it('handles a failing history load after a background and foreground return', async () => {
    const { chatApi } = jest.requireMock('../../api');
    chatApi.getMessages.mockImplementation(() => {
      order.push('history');
      return Promise.resolve([]);
    });
    renderHook(() => useChatThread('conv-1', 'me'));
    await settle();
    expect(appStateHandler).toBeDefined();

    chatApi.getMessages.mockImplementation(() => {
      order.push('history-resume');
      return Promise.reject(new Error('history down'));
    });
    await act(() => Promise.resolve(appStateHandler?.('background')));
    await act(() => Promise.resolve(appStateHandler?.('active')));
    await settle();

    expect(order).toContain('history-resume');
    expect(unhandled).toEqual([]);
  });
});
