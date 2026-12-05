const mockPost = jest.fn();
const mockDelete = jest.fn();
jest.mock('../client', () => ({
  __esModule: true,
  default: {
    post: (...a: unknown[]) => mockPost(...a),
    delete: (...a: unknown[]) => mockDelete(...a),
  },
}));

import { notificationsApi } from '../notifications';

const TOKEN = 'ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]';

beforeEach(() => jest.clearAllMocks());

describe('notificationsApi.unregisterDevice', () => {
  it('posts the token in the body and never puts it in the URL', async () => {
    mockPost.mockResolvedValue({ data: undefined });

    await notificationsApi.unregisterDevice(TOKEN);

    expect(mockPost).toHaveBeenCalledWith('/notifications/devices/unregister', { token: TOKEN }, undefined);
    const url = mockPost.mock.calls[0][0] as string;
    expect(url).not.toContain('ExponentPushToken');
    expect(url).not.toContain(encodeURIComponent(TOKEN));
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it('bounds the call with the given timeout', async () => {
    mockPost.mockResolvedValue({ data: undefined });

    await notificationsApi.unregisterDevice(TOKEN, 5000);

    expect(mockPost).toHaveBeenCalledWith(
      '/notifications/devices/unregister',
      { token: TOKEN },
      { timeout: 5000 },
    );
  });

  it('lets a failed request reach the caller', async () => {
    mockPost.mockRejectedValue(new Error('offline'));

    await expect(notificationsApi.unregisterDevice(TOKEN)).rejects.toThrow('offline');
  });
});

describe('notificationsApi.registerDevice', () => {
  it('posts the token and platform to /notifications/devices', async () => {
    mockPost.mockResolvedValue({ data: undefined });

    await notificationsApi.registerDevice(TOKEN, 'ios');

    expect(mockPost).toHaveBeenCalledWith('/notifications/devices', { token: TOKEN, platform: 'ios' });
  });
});
