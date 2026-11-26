const mockIsAvailableAsync = jest.fn();
const mockSignInAsync = jest.fn();
const mockPromptAsync = jest.fn();
const mockExchangeCodeAsync = jest.fn();
const mockAuthRequestCtor = jest.fn();

jest.mock('expo-apple-authentication', () => ({
  isAvailableAsync: (...args: unknown[]) => mockIsAvailableAsync(...args),
  signInAsync: (...args: unknown[]) => mockSignInAsync(...args),
  AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
}));

jest.mock('expo-auth-session', () => ({
  AuthRequest: jest.fn().mockImplementation((config: unknown) => {
    mockAuthRequestCtor(config);
    return { promptAsync: mockPromptAsync, codeVerifier: 'verifier-1' };
  }),
  ResponseType: { Code: 'code', IdToken: 'id_token' },
  exchangeCodeAsync: (...args: unknown[]) => mockExchangeCodeAsync(...args),
  makeRedirectUri: () => 'https://web.example/redirect',
}));
jest.mock('expo-auth-session/providers/google', () => ({
  discovery: { authorizationEndpoint: 'https://accounts.example/auth', tokenEndpoint: 'https://accounts.example/token' },
}));
const mockGetSocialNonce = jest.fn();
jest.mock('../../api/auth', () => ({
  authApi: { getSocialNonce: (...args: unknown[]) => mockGetSocialNonce(...args) },
}));
jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: jest.fn() }));
jest.mock('expo-application', () => ({ applicationId: 'app.besync.mobile' }));

import { Platform } from 'react-native';
import {
  isAppleAvailable,
  isGoogleConfigured,
  signInWithApple,
  signInWithGoogle,
  signInWithProvider,
} from '../socialAuth';

const GOOGLE_VARS = [
  'EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID',
  'EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID',
  'EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID',
] as const;

const setPlatform = (os: 'ios' | 'android' | 'web') => {
  Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os });
};

beforeEach(() => {
  jest.clearAllMocks();
  mockGetSocialNonce.mockResolvedValue({ nonce: 'srv-nonce', expiresIn: 300 });
  for (const name of GOOGLE_VARS) delete process.env[name];
  setPlatform('ios');
});

describe('availability gating', () => {
  it('Google is hidden without client ids and shown with the one for this platform', () => {
    expect(isGoogleConfigured()).toBe(false);
    process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID = 'a.apps.googleusercontent.com';
    expect(isGoogleConfigured()).toBe(false); // iOS build, only the Android id is set
    process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = 'i.apps.googleusercontent.com';
    expect(isGoogleConfigured()).toBe(true);
    setPlatform('android');
    expect(isGoogleConfigured()).toBe(true);
  });

  it('Apple is available on iOS only when the OS says so', async () => {
    mockIsAvailableAsync.mockResolvedValue(true);
    expect(await isAppleAvailable()).toBe(true);
    mockIsAvailableAsync.mockResolvedValue(false);
    expect(await isAppleAvailable()).toBe(false);
  });

  it('Apple is unavailable off iOS and never asks the OS there', async () => {
    mockIsAvailableAsync.mockResolvedValue(true);
    setPlatform('android');
    expect(await isAppleAvailable()).toBe(false);
    expect(mockIsAvailableAsync).not.toHaveBeenCalled();
  });

  it('Apple availability check failures mean "not available", not a crash', async () => {
    mockIsAvailableAsync.mockRejectedValue(new Error('boom'));
    expect(await isAppleAvailable()).toBe(false);
  });
});

describe('signInWithApple', () => {
  it('requests email and full name and returns the identity token with the name', async () => {
    mockSignInAsync.mockResolvedValue({
      identityToken: 'apple.jwt',
      fullName: { givenName: 'Ada', familyName: 'Lovelace' },
    });
    const credential = await signInWithApple();
    expect(credential).toEqual({
      provider: 'apple',
      idToken: 'apple.jwt',
      displayName: 'Ada Lovelace',
      nonce: 'srv-nonce',
    });
    expect(mockSignInAsync).toHaveBeenCalledWith({ requestedScopes: [1, 0], nonce: 'srv-nonce' }); // EMAIL, FULL_NAME
    expect(mockGetSocialNonce).toHaveBeenCalledWith('login');
  });

  it('asks for a nonce with the given purpose', async () => {
    mockSignInAsync.mockResolvedValue({ identityToken: 'apple.jwt', fullName: null });
    await signInWithProvider('apple', 'delete');
    expect(mockGetSocialNonce).toHaveBeenCalledWith('delete');
  });

  it('signs in without a nonce when the nonce request fails', async () => {
    mockGetSocialNonce.mockRejectedValue(new Error('offline'));
    mockSignInAsync.mockResolvedValue({ identityToken: 'apple.jwt', fullName: null });
    const credential = await signInWithApple();
    expect(credential).toEqual({ provider: 'apple', idToken: 'apple.jwt', displayName: undefined });
    expect(mockSignInAsync).toHaveBeenCalledWith({ requestedScopes: [1, 0] });
  });

  it('has no display name on later sign-ins (Apple sends it once)', async () => {
    mockSignInAsync.mockResolvedValue({ identityToken: 'apple.jwt', fullName: null });
    expect((await signInWithApple())?.displayName).toBeUndefined();
  });

  it('returns null when the user cancels', async () => {
    mockSignInAsync.mockRejectedValue(Object.assign(new Error('cancel'), { code: 'ERR_REQUEST_CANCELED' }));
    expect(await signInWithApple()).toBeNull();
  });

  it('rethrows real failures and a missing identity token', async () => {
    mockSignInAsync.mockRejectedValue(Object.assign(new Error('nope'), { code: 'ERR_REQUEST_FAILED' }));
    await expect(signInWithApple()).rejects.toThrow('nope');
    mockSignInAsync.mockResolvedValue({ identityToken: null, fullName: null });
    await expect(signInWithApple()).rejects.toMatchObject({ code: 'APPLE_NO_TOKEN' });
  });
});

describe('signInWithGoogle', () => {
  beforeEach(() => {
    process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = '123-abc.apps.googleusercontent.com';
  });

  it('refuses to start without a client id for this platform', async () => {
    delete process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
    await expect(signInWithGoogle()).rejects.toMatchObject({ code: 'GOOGLE_NOT_CONFIGURED' });
  });

  it('uses code + PKCE with the reversed client id redirect on iOS and returns the ID token', async () => {
    mockPromptAsync.mockResolvedValue({ type: 'success', params: { code: 'auth-code' } });
    mockExchangeCodeAsync.mockResolvedValue({ idToken: 'google.jwt' });

    expect(await signInWithGoogle()).toEqual({
      provider: 'google',
      idToken: 'google.jwt',
      nonce: 'srv-nonce',
    });

    const config = mockAuthRequestCtor.mock.calls[0][0];
    expect(config.clientId).toBe('123-abc.apps.googleusercontent.com');
    expect(config.redirectUri).toBe('com.googleusercontent.apps.123-abc:/oauthredirect');
    expect(config.responseType).toBe('code');
    expect(config.usePKCE).toBe(true);
    expect(config.scopes).toEqual(['openid', 'profile', 'email']);
    expect(config.extraParams.nonce).toBe('srv-nonce');
    expect(mockGetSocialNonce).toHaveBeenCalledWith('login');
    expect(mockExchangeCodeAsync.mock.calls[0][0]).toMatchObject({
      code: 'auth-code',
      extraParams: { code_verifier: 'verifier-1' },
    });
  });

  it('uses the package name as the redirect scheme on Android', async () => {
    setPlatform('android');
    process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID = 'and.apps.googleusercontent.com';
    mockPromptAsync.mockResolvedValue({ type: 'success', params: { code: 'c' } });
    mockExchangeCodeAsync.mockResolvedValue({ idToken: 'g' });
    await signInWithGoogle();
    expect(mockAuthRequestCtor.mock.calls[0][0].redirectUri).toBe('app.besync.mobile:/oauthredirect');
  });

  it('asks for the ID token directly with the server nonce on web', async () => {
    setPlatform('web');
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = 'web.apps.googleusercontent.com';
    mockPromptAsync.mockResolvedValue({ type: 'success', params: { id_token: 'web.jwt' } });
    expect(await signInWithGoogle()).toEqual({ provider: 'google', idToken: 'web.jwt', nonce: 'srv-nonce' });
    const config = mockAuthRequestCtor.mock.calls[0][0];
    expect(config.responseType).toBe('id_token');
    expect(config.usePKCE).toBe(false);
    expect(config.extraParams.nonce).toBe('srv-nonce');
    expect(mockExchangeCodeAsync).not.toHaveBeenCalled();
  });

  it('signs in without a nonce when the nonce request fails (native and web)', async () => {
    mockGetSocialNonce.mockRejectedValue(new Error('offline'));
    mockPromptAsync.mockResolvedValue({ type: 'success', params: { code: 'c' } });
    mockExchangeCodeAsync.mockResolvedValue({ idToken: 'g' });
    expect(await signInWithGoogle()).toEqual({ provider: 'google', idToken: 'g' });
    expect(mockAuthRequestCtor.mock.calls[0][0].extraParams).toEqual({ prompt: 'select_account' });
  });

  it.each(['cancel', 'dismiss'])('returns null when the user ends the flow (%s)', async (type) => {
    mockPromptAsync.mockResolvedValue({ type });
    expect(await signInWithGoogle()).toBeNull();
    expect(mockExchangeCodeAsync).not.toHaveBeenCalled();
  });

  it('throws on a provider error and when no ID token comes back', async () => {
    mockPromptAsync.mockResolvedValue({ type: 'error', params: {} });
    await expect(signInWithGoogle()).rejects.toMatchObject({ code: 'GOOGLE_AUTH_FAILED' });
    mockPromptAsync.mockResolvedValue({ type: 'success', params: { code: 'c' } });
    mockExchangeCodeAsync.mockResolvedValue({ idToken: undefined });
    await expect(signInWithGoogle()).rejects.toMatchObject({ code: 'GOOGLE_NO_ID_TOKEN' });
  });

  it('rejects a malformed iOS client id instead of building a broken redirect', async () => {
    process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = 'not-a-google-client-id';
    await expect(signInWithGoogle()).rejects.toMatchObject({ code: 'GOOGLE_BAD_CLIENT_ID' });
  });
});
