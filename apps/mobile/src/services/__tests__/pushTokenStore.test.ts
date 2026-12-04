const mockGetItem = jest.fn();
const mockSetItem = jest.fn<Promise<void>, [string, string]>(async () => undefined);
const mockDeleteItem = jest.fn<Promise<void>, [string]>(async () => undefined);
jest.mock('../../utils/storage', () => ({
  storage: {
    getItem: (...a: unknown[]) => mockGetItem(...a),
    setItem: (key: string, value: string) => mockSetItem(key, value),
    deleteItem: (key: string) => mockDeleteItem(key),
  },
}));

import {
  getPendingUnregisterToken,
  getRegisteredToken,
  isExpoPushToken,
  markTokenPendingUnregister,
} from '../pushTokenStore';

const TOKEN = 'ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]';

beforeEach(() => jest.clearAllMocks());

describe('isExpoPushToken', () => {
  it.each([TOKEN, 'ExpoPushToken[abc-123_x]'])('accepts %s', (value) => {
    expect(isExpoPushToken(value)).toBe(true);
  });

  it.each([
    ['empty', ''],
    ['no brackets', 'ExponentPushToken'],
    ['whitespace inside', 'ExponentPushToken[a b]'],
    ['a path segment', '../../users/me'],
    ['query characters', 'ExponentPushToken[a]?x=1'],
    ['too long', `ExponentPushToken[${'a'.repeat(300)}]`],
    ['not a string', 42],
    ['null', null],
  ])('rejects %s', (_label, value) => {
    expect(isExpoPushToken(value)).toBe(false);
  });
});

describe('stored token validation', () => {
  it('returns a stored Expo token', async () => {
    mockGetItem.mockResolvedValue(TOKEN);
    await expect(getRegisteredToken()).resolves.toBe(TOKEN);
    await expect(getPendingUnregisterToken()).resolves.toBe(TOKEN);
  });

  it('discards a stored value that is not Expo-token shaped', async () => {
    mockGetItem.mockResolvedValue('../../account');
    await expect(getRegisteredToken()).resolves.toBeNull();
    await expect(getPendingUnregisterToken()).resolves.toBeNull();
  });

  it('returns null when storage fails', async () => {
    mockGetItem.mockRejectedValue(new Error('keychain locked'));
    await expect(getRegisteredToken()).resolves.toBeNull();
  });

  it('does not mark a malformed registered token as pending unregister', async () => {
    mockGetItem.mockResolvedValue('garbage');
    await expect(markTokenPendingUnregister()).resolves.toBeNull();
    expect(mockSetItem).not.toHaveBeenCalled();
  });

  it('moves a valid registered token to pending unregister', async () => {
    mockGetItem.mockResolvedValue(TOKEN);
    await expect(markTokenPendingUnregister()).resolves.toBe(TOKEN);
    expect(mockSetItem).toHaveBeenCalledWith('besync_push_pending_unregister', TOKEN);
    expect(mockDeleteItem).toHaveBeenCalledWith('besync_push_token');
  });
});
