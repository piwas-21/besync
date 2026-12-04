jest.mock('../../constants', () => ({ API_BASE_URL: 'http://api.test/api/v1' }));
const mockFresh = jest.fn();
const mockRefresh = jest.fn();
jest.mock('../../api/tokenRefresh', () => ({
  getFreshAccessToken: () => mockFresh(),
  refreshAccessToken: () => mockRefresh(),
  isRefreshRejected: (e: unknown) => !!(e && (e as { rejected?: boolean }).rejected),
}));
const mockEnd = jest.fn(async () => undefined);
let mockLoggingOut = false;
jest.mock('../../api/sessionEvents', () => ({
  endSession: () => mockEnd(),
  isLoggingOut: () => mockLoggingOut,
}));

type Handler = (...a: unknown[]) => unknown;
class FakeEmitter {
  handlers = new Map<string, Handler[]>();
  on(ev: string, fn: Handler) {
    this.handlers.set(ev, [...(this.handlers.get(ev) ?? []), fn]);
    return this;
  }
  removeAllListeners() {
    this.handlers.clear();
  }
  async fire(ev: string, ...args: unknown[]) {
    for (const h of this.handlers.get(ev) ?? []) await h(...args);
  }
}
class FakeSocket extends FakeEmitter {
  auth: unknown = null;
  active = true;
  connect = jest.fn();
  disconnect = jest.fn();
  io = Object.assign(new FakeEmitter(), { opts: {} as Record<string, unknown> });
}
const mockSockets: FakeSocket[] = [];
const mockIo = jest.fn((..._args: unknown[]) => {
  const s = new FakeSocket();
  mockSockets.push(s);
  return s;
});
jest.mock('socket.io-client', () => ({ io: (...a: unknown[]) => mockIo(...a) }));

type Mod = typeof import('../chatSocket');
let m: Mod;

const flush = () => new Promise<void>((r) => setImmediate(() => r()));

beforeEach(() => {
  jest.resetModules();
  mockSockets.length = 0;
  mockIo.mockClear();
  mockFresh.mockReset();
  mockRefresh.mockReset();
  mockEnd.mockClear();
  mockLoggingOut = false;
  mockFresh.mockResolvedValue('tok1');
  m = require('../chatSocket');
});

describe('chatSocket creation', () => {
  it('waits for getFreshAccessToken (refresh-if-near-expiry) before connecting and uses that token', async () => {
    let release!: (t: string) => void;
    mockFresh.mockReturnValue(new Promise<string>((r) => (release = r)));
    const p = m.getChatSocket();
    await flush();
    expect(mockIo).not.toHaveBeenCalled();
    release('refreshed');
    await p;
    expect(mockFresh).toHaveBeenCalledTimes(1);
    expect(mockIo.mock.calls[0][1]).toMatchObject({ auth: { token: 'refreshed' }, autoConnect: false });
    expect(mockIo.mock.calls[0][0]).toBe('http://api.test/chat');
  });

  it('rejects as unauthenticated without a token and creates no socket', async () => {
    mockFresh.mockResolvedValue(null);
    await expect(m.getChatSocket()).rejects.toThrow('Not authenticated');
    expect(mockIo).not.toHaveBeenCalled();
  });

  it('returns a rejected promise, never a synchronous throw, when setting up the socket throws', async () => {
    const finallySpy = jest.spyOn(Promise.prototype, 'finally').mockImplementationOnce(() => {
      throw new Error('setup failed');
    });
    let returned: Promise<unknown> | undefined;
    try {
      expect(() => {
        returned = m.getChatSocket();
      }).not.toThrow();
    } finally {
      finallySpy.mockRestore();
    }
    await expect(returned).rejects.toThrow('setup failed');
  });

  it('concurrent callers share one socket', async () => {
    const [a, b] = await Promise.all([m.getChatSocket(), m.getChatSocket()]);
    expect(a).toBe(b);
    expect(mockIo).toHaveBeenCalledTimes(1);
  });
});

describe('chatSocket recover (server disconnect)', () => {
  it('refreshes, applies the new token and reconnects', async () => {
    await m.getChatSocket();
    const s = mockSockets[0];
    mockRefresh.mockResolvedValue('tok2');
    await s.fire('disconnect', 'io server disconnect');
    expect(mockRefresh).toHaveBeenCalledTimes(1);
    expect(s.auth).toMatchObject({ token: 'tok2' });
    expect(s.connect).toHaveBeenCalledTimes(1);
    expect(mockEnd).not.toHaveBeenCalled();
  });

  it('a transport disconnect does not trigger recovery', async () => {
    await m.getChatSocket();
    await mockSockets[0].fire('disconnect', 'transport close');
    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it('refused refresh ends the session once and retires the socket', async () => {
    await m.getChatSocket();
    const s = mockSockets[0];
    mockRefresh.mockRejectedValue({ rejected: true });
    await s.fire('disconnect', 'io server disconnect');
    expect(mockEnd).toHaveBeenCalledTimes(1);
    expect(s.disconnect).toHaveBeenCalled();
    expect(s.connect).not.toHaveBeenCalled();
    // retired: the next getChatSocket builds a fresh one
    await m.getChatSocket();
    expect(mockIo).toHaveBeenCalledTimes(2);
    expect(mockSockets[1]).not.toBe(s);
  });

  it('does nothing while logging out', async () => {
    await m.getChatSocket();
    const s = mockSockets[0];
    mockLoggingOut = true;
    await s.fire('disconnect', 'io server disconnect');
    expect(mockRefresh).not.toHaveBeenCalled();
    expect(s.connect).not.toHaveBeenCalled();
    expect(mockEnd).not.toHaveBeenCalled();
  });

  it('connect_error with no automatic retry recovers; while logging out it does not', async () => {
    await m.getChatSocket();
    const s = mockSockets[0];
    s.active = false;
    mockRefresh.mockResolvedValue('tok3');
    mockLoggingOut = true;
    await s.fire('connect_error', new Error('x'));
    expect(mockRefresh).not.toHaveBeenCalled();
    mockLoggingOut = false;
    await s.fire('connect_error', new Error('x'));
    expect(mockRefresh).toHaveBeenCalledTimes(1);
  });

  it('gives up (retires, no more refreshes) after the bounded number of recoveries', async () => {
    await m.getChatSocket();
    const s = mockSockets[0];
    mockRefresh.mockResolvedValue('t');
    for (let i = 0; i < 3; i++) await s.fire('disconnect', 'io server disconnect');
    expect(mockRefresh).toHaveBeenCalledTimes(3);
    await s.fire('disconnect', 'io server disconnect');
    expect(mockRefresh).toHaveBeenCalledTimes(3);
    expect(s.disconnect).toHaveBeenCalled();
  });
});

describe('chatSocket reconnect_attempt', () => {
  it('applies a fresh token to the next attempt', async () => {
    await m.getChatSocket();
    const s = mockSockets[0];
    mockFresh.mockResolvedValue('tok9');
    await s.io.fire('reconnect_attempt');
    expect(s.auth).toMatchObject({ token: 'tok9' });
    expect(s.io.opts.extraHeaders).toEqual({ Authorization: 'Bearer tok9' });
  });

  it('no session available: ends it once and retires the socket', async () => {
    await m.getChatSocket();
    const s = mockSockets[0];
    mockFresh.mockResolvedValue(null);
    await s.io.fire('reconnect_attempt');
    expect(mockEnd).toHaveBeenCalledTimes(1);
    expect(s.disconnect).toHaveBeenCalled();
  });

  it('does nothing while logging out', async () => {
    await m.getChatSocket();
    const s = mockSockets[0];
    mockFresh.mockClear();
    mockFresh.mockResolvedValue(null);
    mockLoggingOut = true;
    await s.io.fire('reconnect_attempt');
    expect(mockFresh).not.toHaveBeenCalled();
    expect(mockEnd).not.toHaveBeenCalled();
    expect(s.disconnect).not.toHaveBeenCalled();
  });

  it('a transient refresh error keeps the socket and the session', async () => {
    await m.getChatSocket();
    const s = mockSockets[0];
    mockFresh.mockRejectedValue(new Error('offline'));
    await s.io.fire('reconnect_attempt');
    expect(mockEnd).not.toHaveBeenCalled();
    expect(s.disconnect).not.toHaveBeenCalled();
  });
});
