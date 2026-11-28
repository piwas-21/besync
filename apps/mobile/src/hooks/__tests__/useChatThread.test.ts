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

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ addListener: () => () => undefined }),
}));
jest.mock('../../api', () => ({
  chatApi: { getMessages: jest.fn(async () => []) },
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
  },
  SocketAckError: class SocketAckError extends Error {
    code?: string;
  },
  getChatSocket: jest.fn(async () => mockSocket),
  disconnectChatSocket: jest.fn(),
  emitWithAck: (...args: unknown[]) => mockEmitWithAck(...args),
}));

import { MAX_JOIN_RETRIES, useChatThread } from '../useChatThread';

const joinCalls = () => mockEmitWithAck.mock.calls.filter((c) => c[1] === JOIN).length;

const advance = (ms: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });

let appStateHandler: ((state: string) => void) | undefined;

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  appStateHandler = undefined;
  // jest-expo mocks currentState as a function; the hook needs a real 'active'.
  Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true, writable: true });
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, h: (s: string) => void) => {
    appStateHandler = h;
    return { remove: jest.fn() };
  }) as unknown as typeof AppState.addEventListener);
  // Every join fails with a transient (non-refusal) error; everything else acks.
  mockEmitWithAck.mockImplementation(async (_sock: unknown, event: string) => {
    if (event === JOIN) throw new Error('Request timed out');
    return {};
  });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('useChatThread load older', () => {
  const msg = (id: string, createdAt: string) => ({
    id,
    conversationId: 'conv-1',
    senderId: 'other',
    content: id,
    createdAt,
    isRead: true,
  });
  const ids = (list: { id: string }[]) => list.map((m) => m.id);
  const fullPage = Array.from({ length: 50 }, (_, i) =>
    msg(`m${String(100 - i).padStart(3, '0')}`, new Date(Date.UTC(2026, 0, 1, 0, 0, 100 - i)).toISOString())
  );

  it('prepends the next page using the oldest message id and drops duplicates', async () => {
    const { chatApi } = jest.requireMock('../../api');
    const older = [
      fullPage[49], // duplicate across the page boundary
      msg('m050', new Date(Date.UTC(2026, 0, 1, 0, 0, 50)).toISOString()),
    ];
    chatApi.getMessages.mockResolvedValueOnce(fullPage).mockResolvedValueOnce(older);

    const { result } = renderHook(() => useChatThread('conv-1', 'me'));
    await advance(0);
    expect(result.current.messages).toHaveLength(50);
    expect(result.current.hasMore).toBe(true);

    await act(async () => {
      await result.current.loadMore();
    });

    expect(chatApi.getMessages).toHaveBeenLastCalledWith('conv-1', 50, 'm051');
    expect(result.current.messages).toHaveLength(51);
    expect(new Set(ids(result.current.messages)).size).toBe(51);
    expect(result.current.messages[50].id).toBe('m050');
    expect(result.current.hasMore).toBe(false);
  });

  it('does not request older pages when the first page was short', async () => {
    const { chatApi } = jest.requireMock('../../api');
    chatApi.getMessages.mockResolvedValueOnce([fullPage[0]]);
    const { result } = renderHook(() => useChatThread('conv-1', 'me'));
    await advance(0);
    expect(result.current.hasMore).toBe(false);
    chatApi.getMessages.mockClear();
    await act(async () => {
      await result.current.loadMore();
    });
    expect(chatApi.getMessages).not.toHaveBeenCalled();
  });

  it('orders messages created in the same instant by id descending', async () => {
    const { chatApi } = jest.requireMock('../../api');
    const t = '2026-01-01T00:00:00.000Z';
    chatApi.getMessages.mockResolvedValueOnce([msg('a', t), msg('c', t), msg('b', t)]);
    const { result } = renderHook(() => useChatThread('conv-1', 'me'));
    await advance(0);
    expect(ids(result.current.messages)).toEqual(['c', 'b', 'a']);
  });
});

describe('useChatThread join retry budget', () => {
  it('gives up after the bounded retries, and a foreground return grants a fresh budget', async () => {
    const { result } = renderHook(() => useChatThread('conv-1', 'me'));
    await advance(0);

    // Initial join plus MAX_JOIN_RETRIES retries (backoff 3s, 6s, ... 15s), then it stops.
    await advance(3000 * 20);
    const exhausted = 1 + MAX_JOIN_RETRIES;
    expect(joinCalls()).toBe(exhausted);
    expect(result.current.error).toBe("Couldn't join the conversation. Check your connection.");
    await advance(3000 * 20);
    expect(joinCalls()).toBe(exhausted); // no further retries on its own

    // Background, then foreground: attach() resets the budget and joins again.
    expect(appStateHandler).toBeDefined();
    await act(async () => appStateHandler?.('background'));
    await act(async () => appStateHandler?.('active'));
    await advance(0);
    expect(joinCalls()).toBe(exhausted + 1);

    // The fresh budget is bounded too: exactly MAX_JOIN_RETRIES more retries, then it stops.
    await advance(3000 * 20);
    expect(joinCalls()).toBe(exhausted + 1 + MAX_JOIN_RETRIES);
    await advance(3000 * 20);
    expect(joinCalls()).toBe(exhausted + 1 + MAX_JOIN_RETRIES);
  });
});
