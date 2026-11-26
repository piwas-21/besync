import {
  SocialAuthError,
  deletionModeFromError,
  mapDeletionError,
  mapSocialLoginError,
  resolveDeletionMode,
  serverMessageOf,
} from '../socialAuthErrors';

const http = (status: number, message?: unknown) => ({
  isAxiosError: true,
  message: `Request failed with status code ${status}`,
  response: { status, data: message === undefined ? {} : { message } },
});

describe('mapSocialLoginError', () => {
  it('explains an unverified Google email', () => {
    const msg = mapSocialLoginError(http(401, 'Your Google account email is not verified'), 'google');
    expect(msg).toMatch(/Google email address is not verified/);
  });

  it('explains an unverified Apple email', () => {
    const msg = mapSocialLoginError(http(401, 'Your Apple account email is not verified'), 'apple');
    expect(msg).toMatch(/Apple email address is not verified/);
  });

  it('asks to sign in with the password when the email already has an account (409)', () => {
    const msg = mapSocialLoginError(
      http(409, 'An account with this email already exists. Sign in with your email and password...'),
      'google',
    );
    expect(msg).toBe('An account with this email already exists. Sign in with your password.');
    expect(msg).not.toMatch(/settings|link/i);
  });

  it('asks for email access when the provider shared none', () => {
    expect(
      mapSocialLoginError(http(401, 'Google token does not contain an email address'), 'google'),
    ).toMatch(/did not share an email/);
    expect(
      mapSocialLoginError(http(400, 'Email is required. Please allow email access'), 'apple'),
    ).toMatch(/need your email address/);
  });

  it('says the provider is unavailable when the server is not configured for it', () => {
    expect(
      mapSocialLoginError(http(400, 'Apple authentication is not configured. Set APPLE_CLIENT_ID'), 'apple'),
    ).toBe('Sign in with Apple is not available right now.');
  });

  it('maps a generic invalid token, inactive account and rate limit', () => {
    expect(mapSocialLoginError(http(401, 'Invalid social login token'), 'google')).toMatch(
      /could not be verified/,
    );
    expect(mapSocialLoginError(http(403, 'Account is not active'), 'apple')).toMatch(/not active/);
    expect(mapSocialLoginError(http(429), 'google')).toMatch(/Too many attempts/);
  });

  it('falls back to generic copy for anything else', () => {
    expect(mapSocialLoginError(http(500), 'google')).toBe('Something went wrong. Please try again.');
    expect(mapSocialLoginError(http(418, 'teapot'), 'apple')).toBe(
      'Something went wrong. Please try again.',
    );
  });

  it('tells a connection problem from a provider failure', () => {
    const offline = { isAxiosError: true, code: 'ERR_NETWORK', message: 'Network Error' };
    expect(mapSocialLoginError(offline, 'google')).toMatch(/reach BeSync/);
    const sdk = new SocialAuthError('GOOGLE_AUTH_FAILED', 'boom');
    expect(mapSocialLoginError(sdk, 'google')).toBe('Google sign-in did not complete. Please try again.');
  });

  it('never throws on odd input and never leaks raw server text', () => {
    expect(() => mapSocialLoginError(null, 'google')).not.toThrow();
    expect(() => mapSocialLoginError('x', 'apple')).not.toThrow();
    expect(mapSocialLoginError(http(500, 'stack trace at line 4'), 'google')).not.toMatch(/stack/);
  });

  it('copes with class-validator array messages', () => {
    expect(mapSocialLoginError(http(400, ['idToken should not be empty']), 'google')).toBe(
      'Something went wrong. Please try again.',
    );
  });
});

describe('mapDeletionError', () => {
  it('shows the server message, which already says what to do', () => {
    expect(mapDeletionError(http(403, 'This Google/Apple account is not linked to your BeSync account.'), 'google')).toBe(
      'This Google/Apple account is not linked to your BeSync account.',
    );
  });
  it('has fallbacks without a message', () => {
    expect(mapDeletionError(http(429))).toMatch(/Too many attempts/);
    expect(mapDeletionError(http(500))).toBe('Something went wrong. Please try again.');
    expect(mapDeletionError(new SocialAuthError('APPLE_NO_TOKEN', 'x'), 'apple')).toMatch(
      /Apple confirmation did not complete/,
    );
    expect(mapDeletionError(new Error('boom'))).toBe('Something went wrong. Please try again.');
  });
  it('shows a connection message, not a provider message, when the request never reached the server', () => {
    const offline = { isAxiosError: true, code: 'ERR_NETWORK', message: 'Network Error' };
    expect(mapDeletionError(offline, 'apple')).toMatch(/reach BeSync/);
    expect(mapDeletionError(offline, 'google')).not.toMatch(/confirmation did not complete/);
    expect(mapDeletionError(offline)).toMatch(/reach BeSync/);
  });
});

describe('serverMessageOf', () => {
  it('returns the server message or null', () => {
    expect(serverMessageOf(http(401, 'nope'))).toBe('nope');
    expect(serverMessageOf(http(401))).toBeNull();
    expect(serverMessageOf(undefined)).toBeNull();
  });
});

describe('deletionModeFromError / resolveDeletionMode', () => {
  const USE_SOCIAL =
    'This account signs in with Google or Apple: confirm with that provider, or set a password with "Forgot password" first.';
  const USE_PASSWORD = 'This account has a password: enter your password to delete it.';

  it('reads which proof the server wants', () => {
    expect(deletionModeFromError(http(401, USE_SOCIAL))).toBe('social');
    expect(deletionModeFromError(http(401, USE_PASSWORD))).toBe('password');
  });

  it('ignores other failures (wrong password, stale token, lock)', () => {
    expect(deletionModeFromError(http(401, 'Incorrect password.'))).toBeNull();
    expect(deletionModeFromError(http(403, USE_SOCIAL))).toBeNull();
    expect(deletionModeFromError(http(429, 'locked'))).toBeNull();
    expect(deletionModeFromError(new Error('Network Error'))).toBeNull();
  });

  it('uses the social form for has_password === false, the password form otherwise', () => {
    expect(resolveDeletionMode(false, null)).toBe('social');
    expect(resolveDeletionMode(true, null)).toBe('password');
    expect(resolveDeletionMode(undefined, null)).toBe('password');
  });

  it('lets the server override a stale cached user', () => {
    expect(resolveDeletionMode(true, 'social')).toBe('social');
    expect(resolveDeletionMode(false, 'password')).toBe('password');
  });
});

describe('replay-protection codes', () => {
  const coded = (code: string, message = 'whatever') => ({
    isAxiosError: true,
    message: 'Request failed with status code 401',
    response: { status: 401, data: { message, code } },
  });
  const cases: Array<[string, string]> = [
    ['SOCIAL_TOKEN_REUSED', 'This sign-in was already used. Please sign in again.'],
    ['SOCIAL_NONCE_INVALID', 'Sign-in expired or did not match. Please try again.'],
    ['SOCIAL_NONCE_REQUIRED', 'Please update the app to continue.'],
  ];

  it.each(cases)('maps %s for sign-in and deletion', (code, text) => {
    expect(mapSocialLoginError(coded(code), 'google')).toBe(text);
    expect(mapDeletionError(coded(code), 'apple')).toBe(text);
  });

  it.each(cases)('maps %s by the server message when no code is in the body', (_code, text) => {
    expect(mapSocialLoginError(http(401, text), 'apple')).toBe(text);
  });

  it('ignores an unknown code and a non-401 status', () => {
    expect(mapSocialLoginError(coded('OTHER'), 'google')).toBe('Google sign-in could not be verified. Please try again.');
    const err = { isAxiosError: true, message: 'x', response: { status: 403, data: { code: 'SOCIAL_TOKEN_REUSED' } } };
    expect(mapSocialLoginError(err, 'google')).toMatch(/not active/);
  });
});
