jest.mock('../../constants', () => ({ API_BASE_URL: 'http://api.test/api/v1' }));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '2.3.4' } },
}));
const mockFresh = jest.fn();
const mockRefresh = jest.fn();
jest.mock('../../api/tokenRefresh', () => ({
  getFreshAccessToken: () => mockFresh(),
  refreshAccessToken: () => mockRefresh(),
  // The real predicate: a 426 APP_UPDATE_REQUIRED must not count as a rejected refresh.
  isRefreshRejected: (e: unknown) =>
    jest.requireActual<typeof import('../../api/tokenRefresh')>('../../api/tokenRefresh').isRefreshRejected(e),
}));
jest.mock('../../api/sessionEvents', () => ({
  endSession: jest.fn(async () => undefined),
  isLoggingOut: () => false,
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
  active = false;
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

import { getChatSocket } from '../chatSocket';
import { isUpdateRequired, markUpdateRequired } from '../../api/appVersion';
import { endSession } from '../../api/sessionEvents';

beforeEach(() => {
  mockFresh.mockResolvedValue('tok1');
});

describe('chatSocket app version', () => {
  it('sends appVersion and appPlatform in the handshake auth', async () => {
    await getChatSocket();
    expect(mockIo.mock.calls[0][1]).toMatchObject({
      auth: { token: 'tok1', appVersion: '2.3.4', appPlatform: 'ios' },
    });
  });

  it('a connect_error with code APP_UPDATE_REQUIRED flips the update state and does not refresh', async () => {
    const sock = await getChatSocket();
    expect(isUpdateRequired()).toBe(false);
    const s = sock as unknown as FakeSocket;
    await s.fire('connect_error', { data: { code: 'APP_UPDATE_REQUIRED' } });
    expect(isUpdateRequired()).toBe(true);
    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it('recover: a refresh failing with the update flag set retires the socket without ending the session', async () => {
    markUpdateRequired();
    const sock = (await getChatSocket()) as unknown as FakeSocket;
    mockRefresh.mockRejectedValue({
      isAxiosError: true,
      response: { status: 426, data: { code: 'APP_UPDATE_REQUIRED' } },
    });
    await sock.fire('disconnect', 'io server disconnect');
    expect(mockRefresh).toHaveBeenCalledTimes(1);
    expect(endSession).not.toHaveBeenCalled();
    expect(sock.disconnect).toHaveBeenCalled(); // retired
  });
});
