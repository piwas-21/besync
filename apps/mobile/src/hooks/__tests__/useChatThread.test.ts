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

import { useChatThread } from '../useChatThread';

const MAX_JOIN_RETRIES = 5; // mirrors useChatThread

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
