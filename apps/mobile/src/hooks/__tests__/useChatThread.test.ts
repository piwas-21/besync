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

import { MAX_GAP_PAGES, MAX_JOIN_RETRIES, useChatThread } from '../useChatThread';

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
    msg(
      `m${String(100 - i).padStart(3, '0')}`,
      new Date(Date.UTC(2026, 0, 1, 0, 0, 100 - i)).toISOString()
    )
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

describe('useChatThread reconnect gap and load-more guards', () => {
  const at = (n: number) => new Date(Date.UTC(2026, 0, 1, 0, 0, n)).toISOString();
  const mk = (n: number) => ({
    id: `m${String(n).padStart(4, '0')}`,
    conversationId: 'conv-1',
    senderId: 'other',
    content: String(n),
    createdAt: at(n),
    isRead: true,
  });
  /** Messages hi..lo, newest first. */
  const range = (hi: number, lo: number) =>
    Array.from({ length: hi - lo + 1 }, (_, i) => mk(hi - i));

  // Joins succeed, so a reconnect triggers loadHistory.
  const joinOk = () => mockEmitWithAck.mockImplementation(async () => ({}));

  /** In-memory server: pages newest-first, keyset by `before` id. */
  const serverWith = (all: ReturnType<typeof mk>[]) => {
    const { chatApi } = jest.requireMock('../../api');
    chatApi.getMessages.mockImplementation(async (_c: string, limit: number, before?: string) => {
      const start = before ? all.findIndex((m) => m.id === before) + 1 : 0;
      return all.slice(start, start + limit);
    });
    return chatApi.getMessages as jest.Mock;
  };

  const reconnect = async () => {
    await act(async () => appStateHandler?.('background'));
    await act(async () => appStateHandler?.('active'));
    await advance(0);
  };

  it('fills a gap larger than one page after reconnect without duplicates', async () => {
    joinOk();
    const { chatApi } = jest.requireMock('../../api');
    chatApi.getMessages.mockResolvedValueOnce(range(100, 51));
    const { result } = renderHook(() => useChatThread('conv-1', 'me'));
    await advance(0);
    expect(result.current.messages).toHaveLength(50);

    const get = serverWith(range(260, 1)); // 160 arrived while offline
    get.mockClear();
    await reconnect();

    const list = result.current.messages.map((m) => m.id);
    expect(new Set(list).size).toBe(list.length);
    expect(list).toEqual(range(260, 51).map((m) => m.id)); // contiguous, no hole
  });

  it('resets to the newest page after MAX_GAP_PAGES and lets paging fill backwards', async () => {
    joinOk();
    const { chatApi } = jest.requireMock('../../api');
    chatApi.getMessages.mockResolvedValueOnce(range(100, 51));
    const { result } = renderHook(() => useChatThread('conv-1', 'me'));
    await advance(0);

    const get = serverWith(range(2000, 1));
    get.mockClear();
    await reconnect();

    expect(get).toHaveBeenCalledTimes(MAX_GAP_PAGES);
    expect(result.current.messages.map((m) => m.id)).toEqual(range(2000, 1951).map((m) => m.id));
    expect(result.current.hasMore).toBe(true);
  });

  const newMessageHandler = () => {
    const calls = mockSocket.on.mock.calls.filter((c: unknown[]) => c[0] === 'new_message');
    return calls[calls.length - 1][1] as (m: unknown) => void;
  };

  it('keeps a socket message that arrives during the gap loop when the list is reset', async () => {
    joinOk();
    const { chatApi } = jest.requireMock('../../api');
    chatApi.getMessages.mockResolvedValueOnce(range(100, 51));
    const { result } = renderHook(() => useChatThread('conv-1', 'me'));
    await advance(0);

    const get = serverWith(range(2000, 1));
    get.mockClear();
    const base = get.getMockImplementation() as (...a: unknown[]) => Promise<unknown>;
    get.mockImplementation(async (...a: unknown[]) => {
      if (get.mock.calls.length === 3)
        act(() => newMessageHandler()({ ...mk(3000), senderId: 'me' }));
      return base(...a);
    });
    await reconnect();

    expect(get).toHaveBeenCalledTimes(MAX_GAP_PAGES);
    expect(result.current.messages.map((m) => m.id)).toEqual([
      mk(3000).id,
      ...range(2000, 1951).map((m) => m.id),
    ]);
  });

  it('discards a loadMore that was in flight when the list was reset', async () => {
    joinOk();
    const { chatApi } = jest.requireMock('../../api');
    chatApi.getMessages.mockResolvedValueOnce(range(100, 51));
    const { result } = renderHook(() => useChatThread('conv-1', 'me'));
    await advance(0);

    let resolve!: (v: unknown) => void;
    chatApi.getMessages.mockImplementationOnce(() => new Promise((r) => (resolve = r)));
    let pending!: Promise<void>;
    act(() => {
      pending = result.current.loadMore();
    });
    serverWith(range(2000, 1));
    await reconnect();
    await act(async () => {
      resolve([mk(50)]);
      await pending;
    });

    expect(result.current.messages.map((m) => m.id)).toEqual(range(2000, 1951).map((m) => m.id));
    expect(result.current.hasMore).toBe(true);
  });

  it('runs overlapping loadHistory calls once', async () => {
    joinOk();
    const { chatApi } = jest.requireMock('../../api');
    let resolve!: (v: unknown) => void;
    chatApi.getMessages.mockImplementationOnce(() => new Promise((r) => (resolve = r)));
    renderHook(() => useChatThread('conv-1', 'me'));
    await advance(0); // initial load pending; the join also asks for history
    expect(chatApi.getMessages).toHaveBeenCalledTimes(1);
    await act(async () => resolve([]));
  });

  it('runs a reconnect that arrives during a catch-up once more afterwards', async () => {
    joinOk();
    const { chatApi } = jest.requireMock('../../api');
    chatApi.getMessages.mockResolvedValueOnce([mk(1)]);
    const { result } = renderHook(() => useChatThread('conv-1', 'me'));
    await advance(0);

    // A catch-up of the shown list starts and stays pending.
    let resolveCatchUp!: (v: unknown) => void;
    chatApi.getMessages.mockClear();
    chatApi.getMessages
      .mockImplementationOnce(() => new Promise((r) => (resolveCatchUp = r)))
      .mockImplementation(async () => [mk(3), mk(2), mk(1)]);
    await reconnect();
    expect(chatApi.getMessages).toHaveBeenCalledTimes(1);

    await reconnect(); // a second reconnect while the catch-up is still running
    expect(chatApi.getMessages).toHaveBeenCalledTimes(1);

    await act(async () => resolveCatchUp([mk(2), mk(1)]));
    await advance(0);
    // The queued run fetched again and picked up the message sent meanwhile.
    expect(chatApi.getMessages).toHaveBeenCalledTimes(2);
    expect(result.current.messages.map((m: { id: string }) => m.id)).toEqual([
      'm0003',
      'm0002',
      'm0001',
    ]);
  });

  it('does not run the first load of an empty thread twice when its join overlaps', async () => {
    joinOk();
    const { chatApi } = jest.requireMock('../../api');
    let resolve!: (v: unknown) => void;
    chatApi.getMessages.mockImplementationOnce(() => new Promise((r) => (resolve = r)));
    renderHook(() => useChatThread('conv-1', 'me'));
    await advance(0);
    await act(async () => resolve([mk(1)]));
    await advance(0);
    expect(chatApi.getMessages).toHaveBeenCalledTimes(1);
  });

  it('merges nothing into the new conversation after a switch mid-loop', async () => {
    joinOk();
    const { chatApi } = jest.requireMock('../../api');
    chatApi.getMessages.mockResolvedValueOnce(range(100, 51));
    const { result, rerender } = renderHook((p: { id: string }) => useChatThread(p.id, 'me'), {
      initialProps: { id: 'conv-1' },
    });
    await advance(0);

    const get = serverWith(range(2000, 1));
    get.mockClear();
    const base = get.getMockImplementation() as (...a: unknown[]) => Promise<unknown>;
    let release!: () => void;
    get.mockImplementation(async (...a: unknown[]) => {
      if (a[0] === 'conv-2') return [];
      if (get.mock.calls.length === 3) await new Promise<void>((r) => (release = r));
      return base(...a);
    });
    await act(async () => appStateHandler?.('background'));
    await act(async () => appStateHandler?.('active'));
    await advance(0); // conv-1 catch-up is parked on its third request
    rerender({ id: 'conv-2' });
    get.mockImplementation(async () => []);
    await advance(0);
    await act(async () => release());
    await advance(0);

    const gapIds = result.current.messages.filter((m) => m.id > mk(100).id);
    expect(gapIds).toHaveLength(0);
  });

  it('keeps the pages collected when a later gap page fails', async () => {
    joinOk();
    const { chatApi } = jest.requireMock('../../api');
    chatApi.getMessages.mockResolvedValueOnce(range(100, 51));
    const { result } = renderHook(() => useChatThread('conv-1', 'me'));
    await advance(0);

    chatApi.getMessages
      .mockResolvedValueOnce(range(260, 211))
      .mockResolvedValueOnce(range(210, 161))
      .mockRejectedValueOnce(new Error('boom'));
    await reconnect();

    expect(result.current.messages.map((m) => m.id)).toEqual(range(260, 161).map((m) => m.id));
    expect(result.current.hasMore).toBe(true);
    expect(result.current.error).toBe('boom');
  });

  it('sends one request for two loadMore calls before a re-render', async () => {
    const { chatApi } = jest.requireMock('../../api');
    chatApi.getMessages.mockResolvedValueOnce(range(100, 51));
    const { result } = renderHook(() => useChatThread('conv-1', 'me'));
    await advance(0);
    let resolve!: (v: unknown) => void;
    chatApi.getMessages.mockClear();
    chatApi.getMessages.mockImplementationOnce(() => new Promise((r) => (resolve = r)));
    await act(async () => {
      const a = result.current.loadMore();
      const b = result.current.loadMore();
      resolve([mk(50)]);
      await Promise.all([a, b]);
    });
    expect(chatApi.getMessages).toHaveBeenCalledTimes(1);
  });

  it('stops retrying load-more after a 400 but retries after network and 5xx errors', async () => {
    const { chatApi } = jest.requireMock('../../api');
    chatApi.getMessages.mockResolvedValueOnce(range(100, 51));
    const { result } = renderHook(() => useChatThread('conv-1', 'me'));
    await advance(0);
    chatApi.getMessages.mockClear();

    chatApi.getMessages.mockRejectedValueOnce(new Error('Network Error'));
    await act(async () => {
      await result.current.loadMore();
    });
    expect(result.current.hasMore).toBe(true);
    chatApi.getMessages.mockRejectedValueOnce({ response: { status: 503 } });
    await act(async () => {
      await result.current.loadMore();
    });
    expect(result.current.hasMore).toBe(true);
    expect(chatApi.getMessages).toHaveBeenCalledTimes(2);

    chatApi.getMessages.mockRejectedValueOnce({ response: { status: 400 } });
    await act(async () => {
      await result.current.loadMore();
    });
    expect(result.current.hasMore).toBe(false);
    await act(async () => {
      await result.current.loadMore();
    });
    expect(chatApi.getMessages).toHaveBeenCalledTimes(3);
  });
});
