import { AxiosError, InternalAxiosRequestConfig } from 'axios';

jest.mock('../../constants', () => ({ API_BASE_URL: 'http://api.test/api/v1' }));
const mockDisconnect = jest.fn();
jest.mock('../../services/chatSocket', () => ({ disconnectChatSocket: () => mockDisconnect() }));
const mockMarkPending = jest.fn(async () => undefined);
jest.mock('../../services/pushTokenStore', () => ({ markTokenPendingUnregister: () => mockMarkPending() }));
const mockGetAccess = jest.fn();
const mockClear = jest.fn(async () => undefined);
jest.mock('../../utils/authTokens', () => ({
  getAccessToken: () => mockGetAccess(),
  clearTokens: () => mockClear(),
}));
const mockRefresh = jest.fn();
jest.mock('../tokenRefresh', () => ({
  refreshAccessToken: () => mockRefresh(),
  isRefreshRejected: (e: unknown) => !!(e && (e as { rejected?: boolean }).rejected),
}));
const mockEndSession = jest.fn(async () => undefined);
jest.mock('../sessionEvents', () => ({
  endSession: () => mockEndSession(),
  registerSessionEnder: (fn: () => Promise<void>) => {
    (globalThis as { __ender?: () => Promise<void> }).__ender = fn;
  },
}));

import { apiClient } from '../client';

// Captured at import time: beforeEach clears mocks.
const registeredEnder = (globalThis as { __ender?: () => Promise<void> }).__ender;

type Reply = { status: number; data?: unknown };
let replies: Reply[];
let seen: { url?: string; auth?: string }[];

const adapter = async (config: InternalAxiosRequestConfig) => {
  const auth = config.headers?.Authorization as string | undefined;
  seen.push({ url: config.url, auth });
  const next = replies.shift() ?? { status: 200 };
  const response = { status: next.status, data: next.data ?? {}, statusText: '', headers: {}, config };
  if (next.status >= 400) {
    throw new AxiosError('fail', String(next.status), config, null, response as never);
  }
  return response;
};

beforeEach(() => {
  replies = [];
  seen = [];
  mockRefresh.mockReset();
  mockEndSession.mockClear();
  mockDisconnect.mockClear();
  mockMarkPending.mockClear();
  mockClear.mockClear();
  mockGetAccess.mockReset();
  mockGetAccess.mockResolvedValue('old');
  apiClient.defaults.adapter = adapter as never;
});

describe('apiClient 401 interceptor', () => {
  it('attaches the bearer token', async () => {
    replies = [{ status: 200 }];
    await apiClient.get('/me');
    expect(seen[0].auth).toBe('Bearer old');
  });

  it('refreshes once and retries the request once with the new token', async () => {
    replies = [{ status: 401 }, { status: 200, data: { ok: 1 } }];
    mockRefresh.mockImplementation(async () => {
      mockGetAccess.mockResolvedValue('new');
      return 'new';
    });
    const res = await apiClient.get('/me');
    expect(res.data).toEqual({ ok: 1 });
    expect(mockRefresh).toHaveBeenCalledTimes(1);
    expect(seen).toHaveLength(2);
    expect(seen[1].auth).toBe('Bearer new');
    expect(mockEndSession).not.toHaveBeenCalled();
  });

  it('skips the refresh when another request already rotated the token', async () => {
    replies = [{ status: 401 }, { status: 200 }];
    // request interceptor reads 'old'; the 401 handler then sees the rotated token
    mockGetAccess.mockResolvedValueOnce('old').mockResolvedValue('newer');
    await apiClient.get('/me');
    expect(mockRefresh).not.toHaveBeenCalled();
    expect(seen[1].auth).toBe('Bearer newer');
  });

  it('a refused refresh ends the session exactly once and does not retry or loop', async () => {
    replies = [{ status: 401 }, { status: 200 }];
    mockRefresh.mockRejectedValue({ rejected: true });
    await expect(apiClient.get('/me')).rejects.toMatchObject({ response: { status: 401 } });
    expect(mockEndSession).toHaveBeenCalledTimes(1);
    expect(mockRefresh).toHaveBeenCalledTimes(1);
    expect(seen).toHaveLength(1);
  });

  it('a transient refresh failure keeps the session and surfaces the refresh error', async () => {
    replies = [{ status: 401 }];
    const boom = new Error('offline');
    mockRefresh.mockRejectedValue(boom);
    await expect(apiClient.get('/me')).rejects.toBe(boom);
    expect(mockEndSession).not.toHaveBeenCalled();
    expect(seen).toHaveLength(1);
  });

  it('a second 401 after a successful refresh is the request error: no second refresh, no endSession', async () => {
    replies = [{ status: 401 }, { status: 401 }];
    mockRefresh.mockImplementation(async () => {
      mockGetAccess.mockResolvedValue('new');
      return 'new';
    });
    await expect(apiClient.get('/me')).rejects.toMatchObject({ response: { status: 401 } });
    expect(mockRefresh).toHaveBeenCalledTimes(1);
    expect(mockEndSession).not.toHaveBeenCalled();
    expect(seen).toHaveLength(2);
  });

  it('non-401 errors pass through untouched', async () => {
    replies = [{ status: 500 }];
    await expect(apiClient.get('/me')).rejects.toMatchObject({ response: { status: 500 } });
    expect(mockRefresh).not.toHaveBeenCalled();
    expect(mockEndSession).not.toHaveBeenCalled();
  });

  it.each([
    '/auth/login',
    '/auth/register',
    '/auth/social',
    '/auth/social/link',
    '/auth/refresh',
    '/auth/forgot-password',
    '/auth/reset-password',
    '/auth/verify-email',
    '/auth/resend-verification',
  ])('401 on %s does not refresh or end the session', async (path) => {
    replies = [{ status: 401 }];
    await expect(apiClient.post(path, {})).rejects.toMatchObject({ response: { status: 401 } });
    expect(mockRefresh).not.toHaveBeenCalled();
    expect(mockEndSession).not.toHaveBeenCalled();
    expect(seen).toHaveLength(1);
  });

  it('allow-list match ignores the query string', async () => {
    replies = [{ status: 401 }];
    await expect(apiClient.post('/auth/social/link?x=1', {})).rejects.toBeDefined();
    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it('registers a session ender that closes the socket, keeps the push token pending and clears tokens', async () => {
    expect(registeredEnder).toBeDefined();
    await registeredEnder!();
    expect(mockDisconnect).toHaveBeenCalledTimes(1);
    expect(mockMarkPending).toHaveBeenCalledTimes(1);
    expect(mockClear).toHaveBeenCalledTimes(1);
  });
});
