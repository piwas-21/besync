import { AxiosError, InternalAxiosRequestConfig } from 'axios';

jest.mock('../../constants', () => ({ API_BASE_URL: 'http://api.test/api/v1' }));
jest.mock('../../services/chatSocket', () => ({ disconnectChatSocket: jest.fn() }));
jest.mock('../../services/pushTokenStore', () => ({ markTokenPendingUnregister: jest.fn() }));
jest.mock('../../utils/authTokens', () => ({
  getAccessToken: async () => 'tok',
  clearTokens: jest.fn(),
}));
jest.mock('../tokenRefresh', () => ({
  refreshAccessToken: jest.fn(),
  isRefreshRejected: () => false,
}));
jest.mock('../sessionEvents', () => ({ endSession: jest.fn(), registerSessionEnder: jest.fn() }));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '2.3.4' } },
}));

import { apiClient } from '../client';
import { isUpdateRequired } from '../appVersion';

let sentHeaders: Record<string, unknown> | undefined;
let reply: { status: number; data?: unknown };

beforeEach(() => {
  sentHeaders = undefined;
  reply = { status: 200 };
  apiClient.defaults.adapter = (async (config: InternalAxiosRequestConfig) => {
    sentHeaders = config.headers?.toJSON() as Record<string, unknown>;
    const response = { status: reply.status, data: reply.data ?? {}, statusText: '', headers: {}, config };
    if (reply.status >= 400) {
      throw new AxiosError('fail', String(reply.status), config, null, response as never);
    }
    return response;
  }) as never;
});

describe('app version headers', () => {
  it('attaches X-App-Version and X-App-Platform to every request', async () => {
    await apiClient.get('/me');
    expect(sentHeaders?.['X-App-Version']).toBe('2.3.4');
    expect(sentHeaders?.['X-App-Platform']).toBe('ios'); // jest-expo default platform
  });
});

describe('update-required detection', () => {
  it('does not flip on 401 or 500', async () => {
    for (const status of [401, 500]) {
      reply = { status };
      await expect(apiClient.get('/auth/login')).rejects.toBeDefined();
    }
    expect(isUpdateRequired()).toBe(false);
  });

  it('does not flip on a bare 426 without the code (e.g. a proxy)', async () => {
    reply = { status: 426, data: { message: 'upgrade' } };
    await expect(apiClient.get('/me')).rejects.toBeDefined();
    expect(isUpdateRequired()).toBe(false);
  });

  it('flips on a 426 response with the code', async () => {
    reply = { status: 426, data: { code: 'APP_UPDATE_REQUIRED' } };
    await expect(apiClient.get('/me')).rejects.toBeDefined();
    expect(isUpdateRequired()).toBe(true);
  });
});
