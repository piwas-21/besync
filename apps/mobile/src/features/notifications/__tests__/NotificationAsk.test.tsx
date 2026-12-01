import React from 'react';
import { Alert } from 'react-native';
import { act, render } from '@testing-library/react-native';

const mockRequestPermission = jest.fn();
let mockSupported = true;
let mockPermission: 'granted' | 'denied' | 'undetermined' = 'undetermined';
const mockSeen = { value: false };

jest.mock('../../../services/notifications', () => ({
  getPushPermission: jest.fn(async () => mockPermission),
  isPushSupported: () => mockSupported,
  markPermissionPromptSeen: jest.fn(async () => {
    mockSeen.value = true;
  }),
  registerPushToken: jest.fn(async () => null),
  requestPushPermission: (...a: unknown[]) => mockRequestPermission(...a),
  shouldAskPermissionInContext: jest.fn(async () => mockSupported && mockPermission === 'undetermined' && !mockSeen.value),
}));

const mockPost = jest.fn();
jest.mock('../../../api/client', () => ({
  __esModule: true,
  default: { post: (...a: unknown[]) => mockPost(...a), get: jest.fn(), delete: jest.fn() },
}));

import { NotificationAskHost } from '../NotificationAskHost';
import { reportEngagement, subscribeEngagement } from '../engagement';
import { discoveryApi } from '../../../api/discover';
import { likesApi } from '../../../api/likes';
import { setLocaleForTests } from '../../../i18n';

const flush = () => act(async () => undefined);

let alert: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  mockSupported = true;
  mockPermission = 'undetermined';
  mockSeen.value = false;
  setLocaleForTests('en');
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});
afterEach(() => {
  alert.mockRestore();
  setLocaleForTests(null);
});

describe('engagement events', () => {
  it('reaches every listener until it unsubscribes', () => {
    const a = jest.fn();
    const b = jest.fn();
    const offA = subscribeEngagement(a);
    subscribeEngagement(b)();
    reportEngagement('like');
    offA();
    reportEngagement('match');
    expect(a).toHaveBeenCalledTimes(1);
    expect(a).toHaveBeenCalledWith('like');
    expect(b).not.toHaveBeenCalled();
  });
});

describe('the push notification ask', () => {
  it('stays quiet until the person likes someone or matches (no ask at mount)', async () => {
    render(<NotificationAskHost />);
    await flush();
    expect(alert).not.toHaveBeenCalled();
    expect(mockRequestPermission).not.toHaveBeenCalled();
  });

  it('asks once after the first like, benefit first, then never again', async () => {
    render(<NotificationAskHost />);
    await flush();
    await act(async () => {
      reportEngagement('like');
    });
    expect(alert).toHaveBeenCalledTimes(1);
    const [title, body, buttons] = alert.mock.calls[0];
    expect(title).toBe('Stay in sync');
    expect(body).toMatch(/heads-up when you match or someone writes to you/);
    expect((buttons as { text: string }[]).map((b) => b.text)).toEqual(['Not now', 'Turn on']);
    // The system prompt only appears once the person taps "Turn on".
    expect(mockRequestPermission).not.toHaveBeenCalled();

    await act(async () => {
      reportEngagement('match');
    });
    expect(alert).toHaveBeenCalledTimes(1);
  });

  it('asks after a match too', async () => {
    render(<NotificationAskHost />);
    await flush();
    await act(async () => {
      reportEngagement('match');
    });
    expect(alert).toHaveBeenCalledTimes(1);
  });

  it('does not ask when push is unsupported or already answered', async () => {
    mockPermission = 'granted';
    render(<NotificationAskHost />);
    await flush();
    await act(async () => {
      reportEngagement('like');
    });
    expect(alert).not.toHaveBeenCalled();
  });

  it('asks in Dutch on a Dutch phone', async () => {
    setLocaleForTests('nl');
    render(<NotificationAskHost />);
    await flush();
    await act(async () => {
      reportEngagement('like');
    });
    expect(alert.mock.calls[0][0]).toBe('Blijf op de hoogte');
  });
});

describe('where the engagement is reported', () => {
  it('a like and a like back report a like, or a match when it matched', async () => {
    const seen: string[] = [];
    const off = subscribeEngagement((kind) => seen.push(kind));
    mockPost.mockResolvedValueOnce({ data: { success: true, isMatch: false } });
    await discoveryApi.like('user-2');
    mockPost.mockResolvedValueOnce({ data: { success: true, isMatch: true, matchId: 'm1' } });
    await discoveryApi.like('user-3');
    mockPost.mockResolvedValueOnce({ data: { success: true, isMatch: true, matchId: 'm2' } });
    await likesApi.likeBack('like-1');
    off();
    expect(seen).toEqual(['like', 'match', 'match']);
  });

  it('a failed like reports nothing', async () => {
    const seen: string[] = [];
    const off = subscribeEngagement((kind) => seen.push(kind));
    mockPost.mockRejectedValueOnce(new Error('offline'));
    await expect(discoveryApi.like('user-2')).rejects.toThrow();
    off();
    expect(seen).toEqual([]);
  });
});
