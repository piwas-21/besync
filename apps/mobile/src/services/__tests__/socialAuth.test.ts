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
jest.mock('expo-crypto', () => ({ randomUUID: () => 'local-uuid' }));
jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: jest.fn() }));
jest.mock('expo-application', () => ({ applicationId: 'app.besync.mobile' }));

import { Platform } from 'react-native';
import {
  isAppleAvailable,
  isGoogleConfigured,
  signInWithApple,
  signInWithGoogle,
  prefetchSocialNonce,
  registerSocialNonceSurface,
  resetSocialNonceCache,
  setSocialNonceOwner,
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
  resetSocialNonceCache();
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
    await prefetchSocialNonce('login');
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

  it('uses the nonce prefetched for the given purpose', async () => {
    await prefetchSocialNonce('delete');
    mockSignInAsync.mockResolvedValue({ identityToken: 'apple.jwt', fullName: null });
    await signInWithProvider('apple', 'delete');
    expect(mockGetSocialNonce).toHaveBeenCalledWith('delete');
    expect(mockSignInAsync).toHaveBeenCalledWith(expect.objectContaining({ nonce: 'srv-nonce' }));
  });

  it('signs in without a nonce when the nonce request fails', async () => {
    mockGetSocialNonce.mockRejectedValue(new Error('offline'));
    await prefetchSocialNonce('login');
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
    await prefetchSocialNonce('login');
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
    await prefetchSocialNonce('login');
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

  it('native: signs in without a nonce when the nonce request failed', async () => {
    mockGetSocialNonce.mockRejectedValue(new Error('offline'));
    await prefetchSocialNonce('login');
    mockPromptAsync.mockResolvedValue({ type: 'success', params: { code: 'c' } });
    mockExchangeCodeAsync.mockResolvedValue({ idToken: 'g' });
    expect(await signInWithGoogle()).toEqual({ provider: 'google', idToken: 'g' });
    expect(mockAuthRequestCtor.mock.calls[0][0].extraParams).toEqual({ prompt: 'select_account' });
  });

  it('web: sends a local nonce to Google but not to the server when none is ready', async () => {
    setPlatform('web');
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = 'web.apps.googleusercontent.com';
    mockGetSocialNonce.mockRejectedValue(new Error('503'));
    await prefetchSocialNonce('login');
    mockPromptAsync.mockResolvedValue({ type: 'success', params: { id_token: 'web.jwt' } });
    expect(await signInWithGoogle()).toEqual({ provider: 'google', idToken: 'web.jwt' });
    expect(mockAuthRequestCtor.mock.calls[0][0].extraParams.nonce).toBe('local-uuid');
  });

  it('does not wait for the network on click: no nonce ready means no nonce, and a fetch starts', async () => {
    mockPromptAsync.mockResolvedValue({ type: 'success', params: { code: 'c' } });
    mockExchangeCodeAsync.mockResolvedValue({ idToken: 'g' });
    const pending = signInWithGoogle();
    expect(mockPromptAsync).toHaveBeenCalledTimes(1); // reached synchronously
    await pending;
    expect(mockAuthRequestCtor.mock.calls[0][0].extraParams.nonce).toBeUndefined();
    expect(mockGetSocialNonce).toHaveBeenCalledTimes(1); // refill for the next attempt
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

describe('nonce prefetch', () => {
  beforeEach(() => {
    process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = '123-abc.apps.googleusercontent.com';
    mockPromptAsync.mockResolvedValue({ type: 'success', params: { code: 'c' } });
    mockExchangeCodeAsync.mockResolvedValue({ idToken: 'g' });
  });

  it('fetches once while a fresh nonce is cached', async () => {
    await prefetchSocialNonce('login');
    await prefetchSocialNonce('login');
    expect(mockGetSocialNonce).toHaveBeenCalledTimes(1);
  });

  it('refetches after the nonce was used (single use)', async () => {
    mockGetSocialNonce
      .mockResolvedValueOnce({ nonce: 'n1', expiresIn: 300 })
      .mockResolvedValueOnce({ nonce: 'n2', expiresIn: 300 });
    await prefetchSocialNonce('login');
    expect((await signInWithGoogle())?.nonce).toBe('n1');
    await prefetchSocialNonce('login'); // lets the refill finish
    expect((await signInWithGoogle())?.nonce).toBe('n2');
  });

  it('refetches when the cached nonce is older than 3 minutes and never sends the stale one', async () => {
    jest.useFakeTimers();
    try {
      mockGetSocialNonce
        .mockResolvedValueOnce({ nonce: 'old', expiresIn: 300 })
        .mockResolvedValueOnce({ nonce: 'new', expiresIn: 300 });
      await prefetchSocialNonce('login');
      jest.setSystemTime(Date.now() + 4 * 60 * 1000);
      await prefetchSocialNonce('login');
      expect(mockGetSocialNonce).toHaveBeenCalledTimes(2);
      expect((await signInWithGoogle())?.nonce).toBe('new');
    } finally {
      jest.useRealTimers();
    }
  });

  it('keeps nonces per purpose', async () => {
    mockGetSocialNonce.mockImplementation(async (purpose: string) => ({ nonce: `n-${purpose}`, expiresIn: 300 }));
    await prefetchSocialNonce('login');
    await prefetchSocialNonce('delete');
    expect((await signInWithProvider('google', 'delete'))?.nonce).toBe('n-delete');
  });
});

describe('nonce ownership', () => {
  beforeEach(() => {
    process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = '123-abc.apps.googleusercontent.com';
    mockPromptAsync.mockResolvedValue({ type: 'success', params: { code: 'c' } });
    mockExchangeCodeAsync.mockResolvedValue({ idToken: 'g' });
    mockGetSocialNonce.mockImplementation(async (purpose: string) => ({ nonce: `n-${purpose}`, expiresIn: 300 }));
  });

  it('user B never gets the delete nonce prefetched for user A', async () => {
    setSocialNonceOwner('A');
    await prefetchSocialNonce('delete');
    setSocialNonceOwner(null); // logout
    setSocialNonceOwner('B');
    expect((await signInWithProvider('google', 'delete'))?.nonce).toBeUndefined();
  });

  it('discards an in-flight refill that lands after the user changed', async () => {
    let resolveFetch: (v: { nonce: string; expiresIn: number }) => void = () => undefined;
    mockGetSocialNonce.mockImplementationOnce(() => new Promise((r) => { resolveFetch = r; }));
    setSocialNonceOwner('A');
    const refill = prefetchSocialNonce('delete');
    setSocialNonceOwner('B');
    resolveFetch({ nonce: 'A-late', expiresIn: 300 });
    await refill;
    const credential = await signInWithProvider('google', 'delete');
    expect(credential?.nonce).not.toBe('A-late');
  });

  it('refills a registered user-bound purpose right after an owner change, without waiting for a tick', async () => {
    mockGetSocialNonce.mockImplementation(async (purpose: string) => ({
      nonce: `n-${purpose}-${mockGetSocialNonce.mock.calls.length}`,
      expiresIn: 300,
    }));
    setSocialNonceOwner('A');
    registerSocialNonceSurface('delete');
    await prefetchSocialNonce('delete'); // surface mounted for A: n-delete-1
    setSocialNonceOwner('B');
    await prefetchSocialNonce('delete'); // joins the refill already started by the owner change
    expect(mockGetSocialNonce).toHaveBeenCalledTimes(2);
    const credential = await signInWithProvider('google', 'delete');
    expect(credential?.nonce).toBe('n-delete-2'); // B's own nonce, not A's n-delete-1
  });

  it('does not refill user-bound purposes on logout or for purposes never registered', async () => {
    setSocialNonceOwner('A');
    registerSocialNonceSurface('delete');
    await prefetchSocialNonce('delete');
    mockGetSocialNonce.mockClear();
    setSocialNonceOwner(null);
    setSocialNonceOwner('B'); // 'link' was never requested, 'delete' was
    expect(mockGetSocialNonce.mock.calls.map((c) => c[0])).toEqual(['delete']);
  });

  it('stops refilling a purpose once its last surface unregisters (ref-counted)', async () => {
    setSocialNonceOwner('A');
    const first = registerSocialNonceSurface('delete');
    const second = registerSocialNonceSurface('delete');
    first();
    first(); // double release must not steal the second surface's count
    mockGetSocialNonce.mockClear();
    setSocialNonceOwner('B');
    expect(mockGetSocialNonce.mock.calls.map((c) => c[0])).toEqual(['delete']);
    second();
    mockGetSocialNonce.mockClear();
    setSocialNonceOwner('C');
    expect(mockGetSocialNonce).not.toHaveBeenCalled();
  });

  it('keeps the anonymous login nonce across user changes', async () => {
    await prefetchSocialNonce('login');
    setSocialNonceOwner('A');
    setSocialNonceOwner(null);
    expect((await signInWithProvider('google', 'login'))?.nonce).toBe('n-login');
  });
});
