const mockPost = jest.fn();
const mockSaveTokens = jest.fn();

jest.mock('../client', () => ({ __esModule: true, default: { post: (...a: unknown[]) => mockPost(...a) } }));
jest.mock('../../utils/authTokens', () => ({
  saveTokens: (...a: unknown[]) => mockSaveTokens(...a),
  clearTokens: jest.fn(),
  getAccessToken: jest.fn(),
  getRefreshToken: jest.fn(),
}));
jest.mock('../tokenRefresh', () => ({ getFreshAccessToken: jest.fn() }));
jest.mock('../sessionEvents', () => ({ setLoggingOut: jest.fn() }));

import { authApi } from '../auth';
import { gdprApi } from '../gdpr';

beforeEach(() => jest.clearAllMocks());

describe('authApi.socialLogin', () => {
  it('posts the provider token and stores the tokens exactly like password login', async () => {
    const body = {
      token: 'access',
      refreshToken: 'refresh',
      user: { id: 'u1', email: 'a@b.c', emailVerified: true },
      isNewUser: false,
      provider: 'google',
    };
    mockPost.mockResolvedValue({ data: body });

    const result = await authApi.socialLogin({ provider: 'google', idToken: 'google.jwt' });

    expect(mockPost).toHaveBeenCalledWith('/auth/social', { provider: 'google', idToken: 'google.jwt' });
    expect(mockSaveTokens).toHaveBeenCalledTimes(1);
    expect(mockSaveTokens).toHaveBeenCalledWith(body); // same helper and shape as login()
    expect(result).toBe(body);
  });

  it('stores nothing when the backend refuses (409 account exists, 401 unverified email)', async () => {
    mockPost.mockRejectedValue({ response: { status: 409, data: { message: 'exists' } } });
    await expect(authApi.socialLogin({ provider: 'apple', idToken: 'x' })).rejects.toBeDefined();
    expect(mockSaveTokens).not.toHaveBeenCalled();
  });
});

describe('gdprApi.requestDeletion with social proof', () => {
  it('sends the provider and fresh ID token, no password', async () => {
    mockPost.mockResolvedValue({ data: { success: true } });
    await gdprApi.requestDeletion({ socialProvider: 'apple', idToken: 'apple.jwt' });
    expect(mockPost).toHaveBeenCalledWith('/gdpr/delete', { socialProvider: 'apple', idToken: 'apple.jwt' });
  });
});

describe('replay-protection nonce', () => {
  it.each(['login', 'link', 'delete'] as const)('getSocialNonce posts purpose %s', async (purpose) => {
    mockPost.mockResolvedValue({ data: { nonce: 'n1', expiresIn: 300 } });
    await expect(authApi.getSocialNonce(purpose)).resolves.toEqual({ nonce: 'n1', expiresIn: 300 });
    expect(mockPost).toHaveBeenCalledWith('/auth/social/nonce', { purpose });
  });

  it('sends the nonce to /auth/social and /auth/social/link', async () => {
    mockPost.mockResolvedValue({ data: { token: 't', refreshToken: 'r' } });
    await authApi.socialLogin({ provider: 'google', idToken: 'g.jwt', nonce: 'n1' });
    expect(mockPost).toHaveBeenCalledWith('/auth/social', { provider: 'google', idToken: 'g.jwt', nonce: 'n1' });
    await authApi.linkSocial({ provider: 'apple', idToken: 'a.jwt', nonce: 'n2' });
    expect(mockPost).toHaveBeenCalledWith('/auth/social/link', { provider: 'apple', idToken: 'a.jwt', nonce: 'n2' });
  });

  it('sends the nonce to /gdpr/delete', async () => {
    mockPost.mockResolvedValue({ data: { success: true } });
    await gdprApi.requestDeletion({ socialProvider: 'google', idToken: 'g.jwt', nonce: 'n3' });
    expect(mockPost).toHaveBeenCalledWith('/gdpr/delete', { socialProvider: 'google', idToken: 'g.jwt', nonce: 'n3' });
  });
});
