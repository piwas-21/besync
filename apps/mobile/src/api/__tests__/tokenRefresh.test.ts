const mockPost = jest.fn();
jest.mock('axios', () => ({
  __esModule: true,
  default: {
    post: (...args: unknown[]) => mockPost(...args),
    isAxiosError: (e: unknown) => !!(e && (e as { isAxiosError?: boolean }).isAxiosError),
  },
}));

const mockGetAccess = jest.fn();
const mockGetRefresh = jest.fn();
const mockSave = jest.fn();
jest.mock('../../utils/authTokens', () => ({
  getAccessToken: () => mockGetAccess(),
  getRefreshToken: () => mockGetRefresh(),
  saveTokens: (p: unknown) => mockSave(p),
}));
jest.mock('../../constants', () => ({ API_BASE_URL: 'http://api.test/v1' }));

import { Platform } from 'react-native';
import {
  NoRefreshTokenError,
  decodeJwtExp,
  getFreshAccessToken,
  isExpiringSoon,
  isRefreshRejected,
  refreshAccessToken,
} from '../tokenRefresh';

const b64url = (obj: unknown) =>
  Buffer.from(JSON.stringify(obj)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const jwt = (exp?: number) => `h.${b64url(exp === undefined ? {} : { exp })}.s`;
const nowSec = () => Math.floor(Date.now() / 1000);
const axiosErr = (status?: number) => ({ isAxiosError: true, response: status ? { status } : undefined });

beforeEach(() => {
  jest.resetAllMocks();
});

describe('decodeJwtExp / isExpiringSoon', () => {
  it('decodes exp', () => {
    expect(decodeJwtExp(jwt(1234567890))).toBe(1234567890);
  });
  it.each(['', 'abc', 'a.!!!.c', `a.${b64url('x')}.c`, jwt(undefined)])('returns null for unreadable %p', (t) => {
    expect(decodeJwtExp(t)).toBeNull();
  });
  it('decodes UTF-8-free payload with url-safe chars', () => {
    expect(decodeJwtExp(`h.${Buffer.from('{"exp":1,"x":"??>>"}').toString('base64url')}.s`)).toBe(1);
  });
  it('is expiring when expired, inside the 60s skew, or unreadable', () => {
    const now = 1_000_000_000_000;
    expect(isExpiringSoon(jwt(now / 1000 - 10), now)).toBe(true);
    expect(isExpiringSoon(jwt(now / 1000 + 60), now)).toBe(true); // boundary: exactly skew
    expect(isExpiringSoon('garbage', now)).toBe(true);
  });
  it('is not expiring with more than the skew left', () => {
    const now = 1_000_000_000_000;
    expect(isExpiringSoon(jwt(now / 1000 + 61), now)).toBe(false);
  });
});

describe('isRefreshRejected', () => {
  it('treats NoRefreshTokenError and 4xx as refusals', () => {
    expect(isRefreshRejected(new NoRefreshTokenError())).toBe(true);
    expect(isRefreshRejected(axiosErr(401))).toBe(true);
    expect(isRefreshRejected(axiosErr(400))).toBe(true);
  });
  it('treats 5xx, network errors and unknown errors as transient', () => {
    expect(isRefreshRejected(axiosErr(500))).toBe(false);
    expect(isRefreshRejected(axiosErr(undefined))).toBe(false);
    expect(isRefreshRejected(new Error('x'))).toBe(false);
  });
});

describe('refreshAccessToken', () => {
  it('is single-flight: concurrent callers share one request', async () => {
    mockGetRefresh.mockResolvedValue('r1');
    let resolvePost!: (v: unknown) => void;
    mockPost.mockReturnValue(new Promise((r) => (resolvePost = r)));

    const calls = [refreshAccessToken(), refreshAccessToken(), refreshAccessToken()];
    await new Promise<void>((r) => setImmediate(() => r()));
    resolvePost({ data: { token: 'new', refreshToken: 'r2' } });
    const results = await Promise.all(calls);

    expect(results).toEqual(['new', 'new', 'new']);
    expect(mockPost).toHaveBeenCalledTimes(1);
    expect(mockPost.mock.calls[0][0]).toBe('http://api.test/v1/auth/refresh');
    expect(mockPost.mock.calls[0][1]).toEqual({ refreshToken: 'r1' });
    expect(mockSave).toHaveBeenCalledTimes(1);
    expect(mockSave).toHaveBeenCalledWith({ token: 'new', refreshToken: 'r2' });
  });

  it('starts a new request after the previous one settled (also after failure)', async () => {
    mockGetRefresh.mockResolvedValue('r1');
    mockPost.mockRejectedValueOnce(axiosErr(500)).mockResolvedValueOnce({ data: { token: 't', refreshToken: 'r' } });
    await expect(refreshAccessToken()).rejects.toBeTruthy();
    await expect(refreshAccessToken()).resolves.toBe('t');
    expect(mockPost).toHaveBeenCalledTimes(2);
  });

  it('rejects with NoRefreshTokenError and sends nothing when no refresh token is stored', async () => {
    mockGetRefresh.mockResolvedValue(null);
    await expect(refreshAccessToken()).rejects.toBeInstanceOf(NoRefreshTokenError);
    expect(mockPost).not.toHaveBeenCalled();
  });

  describe('web cross-tab lock', () => {
    const originalOS = Platform.OS;
    const g = globalThis as unknown as { navigator?: unknown };
    const originalNavigator = g.navigator;
    afterEach(() => {
      (Platform as { OS: string }).OS = originalOS;
      Object.defineProperty(globalThis, 'navigator', { value: originalNavigator, configurable: true });
    });
    const setWeb = (request: jest.Mock) => {
      (Platform as { OS: string }).OS = 'web';
      Object.defineProperty(globalThis, 'navigator', { value: { locks: { request } }, configurable: true });
    };

    it('runs the refresh inside the lock and re-reads the stored token after acquiring it', async () => {
      const request = jest.fn((_n: string, cb: () => Promise<unknown>) => cb());
      setWeb(request);
      mockGetRefresh.mockResolvedValue('r1');
      mockPost.mockResolvedValue({ data: { token: 'new', refreshToken: 'r2' } });
      await refreshAccessToken();
      expect(request).toHaveBeenCalledWith('besync-refresh', expect.any(Function));
      expect(mockGetRefresh).toHaveBeenCalledTimes(2); // before the lock and inside it
      expect(mockPost).toHaveBeenCalledTimes(1);
    });

    it('reuses a fresh token another tab stored while waiting (no request)', async () => {
      const request = jest.fn((_n: string, cb: () => Promise<unknown>) => cb());
      setWeb(request);
      mockGetRefresh.mockResolvedValueOnce('r-old').mockResolvedValueOnce('r-rotated');
      const fresh = jwt(nowSec() + 3600);
      mockGetAccess.mockResolvedValue(fresh);
      await expect(refreshAccessToken()).resolves.toBe(fresh);
      expect(mockPost).not.toHaveBeenCalled();
    });

    it('still refreshes when the rotated pair is itself expiring', async () => {
      const request = jest.fn((_n: string, cb: () => Promise<unknown>) => cb());
      setWeb(request);
      mockGetRefresh.mockResolvedValueOnce('r-old').mockResolvedValueOnce('r-rotated');
      mockGetAccess.mockResolvedValue(jwt(nowSec() - 5));
      mockPost.mockResolvedValue({ data: { token: 'n', refreshToken: 'r' } });
      await expect(refreshAccessToken()).resolves.toBe('n');
      expect(mockPost).toHaveBeenCalledWith(expect.any(String), { refreshToken: 'r-rotated' }, expect.anything());
    });

    it('does not use locks on native', async () => {
      const request = jest.fn();
      (Platform as { OS: string }).OS = 'ios';
      Object.defineProperty(globalThis, 'navigator', { value: { locks: { request } }, configurable: true });
      mockGetRefresh.mockResolvedValue('r1');
      mockPost.mockResolvedValue({ data: { token: 't', refreshToken: 'r' } });
      await refreshAccessToken();
      expect(request).not.toHaveBeenCalled();
    });
  });
});

describe('refreshAccessToken app version (T-054)', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { isUpdateRequired } = require('../appVersion') as typeof import('../appVersion');

  it('sends the app version headers on /auth/refresh', async () => {
    mockGetRefresh.mockResolvedValue('r1');
    mockPost.mockResolvedValue({ data: { token: 't', refreshToken: 'r' } });
    await refreshAccessToken();
    expect(mockPost.mock.calls[0][2].headers).toMatchObject({ 'X-App-Platform': Platform.OS });
  });

  it('a bare 426 does not flip the update state; 426 + code does', async () => {
    mockGetRefresh.mockResolvedValue('r1');
    mockPost.mockRejectedValueOnce({ isAxiosError: true, response: { status: 426, data: {} } });
    await expect(refreshAccessToken()).rejects.toBeTruthy();
    expect(isUpdateRequired()).toBe(false);
    mockPost.mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 426, data: { code: 'APP_UPDATE_REQUIRED' } },
    });
    await expect(refreshAccessToken()).rejects.toBeTruthy();
    expect(isUpdateRequired()).toBe(true);
  });
});

describe('isRefreshRejected with 426 (T-054)', () => {
  it('426 + APP_UPDATE_REQUIRED is not a rejected session (tokens kept)', () => {
    expect(
      isRefreshRejected({
        isAxiosError: true,
        response: { status: 426, data: { code: 'APP_UPDATE_REQUIRED' } },
      }),
    ).toBe(false);
  });
  it('a bare 426 keeps the plain 4xx handling (rejected)', () => {
    expect(isRefreshRejected({ isAxiosError: true, response: { status: 426, data: {} } })).toBe(true);
  });
});

describe('getFreshAccessToken', () => {
  it('returns null with no stored token', async () => {
    mockGetAccess.mockResolvedValue(null);
    await expect(getFreshAccessToken()).resolves.toBeNull();
  });
  it('returns the stored token without refreshing when not near expiry', async () => {
    const t = jwt(nowSec() + 3600);
    mockGetAccess.mockResolvedValue(t);
    await expect(getFreshAccessToken()).resolves.toBe(t);
    expect(mockPost).not.toHaveBeenCalled();
  });
  it('refreshes when the token is near expiry', async () => {
    mockGetAccess.mockResolvedValue(jwt(nowSec() + 10));
    mockGetRefresh.mockResolvedValue('r1');
    mockPost.mockResolvedValue({ data: { token: 'fresh', refreshToken: 'r2' } });
    await expect(getFreshAccessToken()).resolves.toBe('fresh');
  });
  it('resolves null when the server refuses the refresh', async () => {
    mockGetAccess.mockResolvedValue(jwt(nowSec() - 10));
    mockGetRefresh.mockResolvedValue('r1');
    mockPost.mockRejectedValue(axiosErr(401));
    await expect(getFreshAccessToken()).resolves.toBeNull();
  });
  it('rejects on a transient failure so callers can retry', async () => {
    mockGetAccess.mockResolvedValue(jwt(nowSec() - 10));
    mockGetRefresh.mockResolvedValue('r1');
    mockPost.mockRejectedValue(axiosErr(503));
    await expect(getFreshAccessToken()).rejects.toBeTruthy();
  });
});
