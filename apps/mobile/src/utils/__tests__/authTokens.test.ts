const mockStore = new Map<string, string>();

jest.mock('../storage', () => ({
  storage: {
    getItem: jest.fn(async (k: string) => (mockStore.has(k) ? mockStore.get(k)! : null)),
    setItem: jest.fn(async (k: string, v: string) => {
      mockStore.set(k, v);
    }),
    deleteItem: jest.fn(async (k: string) => {
      mockStore.delete(k);
    }),
  },
}));

import {
  AUTH_SESSION_KEY,
  clearTokens,
  getAccessToken,
  getRefreshToken,
  saveTokens,
} from '../authTokens';
import { storage } from '../storage';

const LEGACY_ACCESS = 'besync_auth_token';
const LEGACY_REFRESH = 'besync_refresh_token';

beforeEach(() => {
  mockStore.clear();
  jest.clearAllMocks();
});

describe('authTokens', () => {
  it('uses the besync_auth_session key', () => {
    expect(AUTH_SESSION_KEY).toBe('besync_auth_session');
  });

  it('returns null when nothing is stored', async () => {
    expect(await getAccessToken()).toBeNull();
    expect(await getRefreshToken()).toBeNull();
  });

  it('saves both tokens in ONE atomic JSON blob', async () => {
    await saveTokens({ token: 'a1', refreshToken: 'r1' });
    expect(storage.setItem).toHaveBeenCalledTimes(1);
    expect(JSON.parse(mockStore.get(AUTH_SESSION_KEY)!)).toEqual({ token: 'a1', refreshToken: 'r1' });
    expect(await getAccessToken()).toBe('a1');
    expect(await getRefreshToken()).toBe('r1');
  });

  it('keeps the stored refresh token when the server sent none', async () => {
    await saveTokens({ token: 'a1', refreshToken: 'r1' });
    await saveTokens({ token: 'a2' });
    expect(await getAccessToken()).toBe('a2');
    expect(await getRefreshToken()).toBe('r1');
  });

  it('falls back to the legacy keys when no blob exists', async () => {
    mockStore.set(LEGACY_ACCESS, 'la');
    mockStore.set(LEGACY_REFRESH, 'lr');
    expect(await getAccessToken()).toBe('la');
    expect(await getRefreshToken()).toBe('lr');
  });

  it('reading legacy keys never writes (no migration race)', async () => {
    mockStore.set(LEGACY_ACCESS, 'la');
    await getAccessToken();
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(storage.deleteItem).not.toHaveBeenCalled();
  });

  it('falls back to legacy keys when the blob is corrupt', async () => {
    mockStore.set(AUTH_SESSION_KEY, '{not json');
    mockStore.set(LEGACY_ACCESS, 'la');
    mockStore.set(LEGACY_REFRESH, 'lr');
    expect(await getAccessToken()).toBe('la');
    expect(await getRefreshToken()).toBe('lr');
  });

  it('prefers the blob over legacy keys', async () => {
    mockStore.set(AUTH_SESSION_KEY, JSON.stringify({ token: 'new', refreshToken: 'newr' }));
    mockStore.set(LEGACY_ACCESS, 'old');
    expect(await getAccessToken()).toBe('new');
  });

  it('saveTokens removes the legacy items; a legacy refresh token is kept when none is supplied', async () => {
    mockStore.set(LEGACY_ACCESS, 'la');
    mockStore.set(LEGACY_REFRESH, 'lr');
    await saveTokens({ token: 'a2' });
    expect(mockStore.has(LEGACY_ACCESS)).toBe(false);
    expect(mockStore.has(LEGACY_REFRESH)).toBe(false);
    expect(await getRefreshToken()).toBe('lr');
  });

  it('clearTokens removes the blob and legacy items', async () => {
    await saveTokens({ token: 'a', refreshToken: 'r' });
    mockStore.set(LEGACY_ACCESS, 'la');
    await clearTokens();
    expect(mockStore.size).toBe(0);
    expect(await getAccessToken()).toBeNull();
  });
});
