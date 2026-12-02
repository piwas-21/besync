import { SocialAuthError, mapDeletionError, mapSocialLoginError } from '../socialAuthErrors';
import { setLocaleForTests } from '../../i18n';

const http = (status: number, message?: unknown, code?: string) => ({
  isAxiosError: true,
  message: `Request failed with status code ${status}`,
  response: { status, data: { ...(message === undefined ? {} : { message }), ...(code ? { code } : {}) } },
});
const offline = { isAxiosError: true, code: 'ERR_NETWORK', message: 'Network Error' };

afterEach(() => setLocaleForTests(null));

/** [name, error, provider, expected English text] for mapSocialLoginError: every branch. */
const LOGIN_CASES: Array<[string, unknown, 'google' | 'apple', string]> = [
  ['replay: token reused (code)', http(401, 'x', 'SOCIAL_TOKEN_REUSED'), 'google', 'This sign-in was already used. Please sign in again.'],
  ['replay: nonce invalid (code)', http(401, 'x', 'SOCIAL_NONCE_INVALID'), 'google', 'Sign-in expired or did not match. Please try again.'],
  ['replay: nonce required (code)', http(401, 'x', 'SOCIAL_NONCE_REQUIRED'), 'apple', 'Please update the app to continue.'],
  ['replay: recognised by server text', http(401, 'Please update the app to continue.'), 'apple', 'Please update the app to continue.'],
  ['connection', offline, 'google', "We couldn't reach BeSync. Check your connection and try again."],
  ['provider step failed', new SocialAuthError('GOOGLE_AUTH_FAILED', 'boom'), 'google', 'Google sign-in did not complete. Please try again.'],
  ['401 email not verified', http(401, 'Your Apple account email is not verified'), 'apple', 'Your Apple email address is not verified. Verify it with Apple and try again.'],
  ['401 no email', http(401, 'token does not contain an email address'), 'google', 'Google did not share an email address. Allow email access for BeSync and try again.'],
  ['401 other', http(401, 'Invalid social login token'), 'google', 'Google sign-in could not be verified. Please try again.'],
  ['409', http(409, 'exists'), 'google', 'An account with this email already exists. Sign in with your password.'],
  ['400 not configured', http(400, 'Apple authentication is not configured'), 'apple', 'Sign in with Apple is not available right now.'],
  ['400 email needed', http(400, 'Email is required'), 'apple', 'We need your email address to create your account. Allow email access in your Apple settings and try again.'],
  ['403', http(403, 'Account is not active'), 'google', 'This account is not active. Contact support if you think this is a mistake.'],
  ['429', http(429), 'google', 'Too many attempts. Please wait a few minutes and try again.'],
  ['anything else', http(500), 'google', 'Something went wrong. Please try again.'],
  ['400 without a known reason', http(400, 'idToken should not be empty'), 'google', 'Something went wrong. Please try again.'],
];

describe('mapSocialLoginError in English (every branch)', () => {
  beforeEach(() => setLocaleForTests('en'));
  it.each(LOGIN_CASES)('%s', (_name, error, provider, expected) => {
    expect(mapSocialLoginError(error, provider)).toBe(expected);
  });
});

describe('mapDeletionError in English (every branch)', () => {
  beforeEach(() => setLocaleForTests('en'));

  it.each([
    ['replay (code)', http(401, 'x', 'SOCIAL_TOKEN_REUSED'), 'apple', 'This sign-in was already used. Please sign in again.'],
    ['server message wins', http(403, 'Not linked.'), 'google', 'Not linked.'],
    ['connection', offline, 'apple', "We couldn't reach BeSync. Check your connection and try again."],
    ['provider step failed', new SocialAuthError('APPLE_NO_TOKEN', 'x'), 'apple', 'Apple confirmation did not complete. Please try again.'],
    ['no provider, no response', new Error('boom'), undefined, 'Something went wrong. Please try again.'],
    ['429', http(429), 'google', 'Too many attempts. Please wait a while and try again.'],
    ['500', http(500), 'google', 'Something went wrong. Please try again.'],
  ] as Array<[string, unknown, 'google' | 'apple' | undefined, string]>)('%s', (_name, error, provider, expected) => {
    expect(mapDeletionError(error, provider)).toBe(expected);
  });
});

describe('socialAuthErrors in Dutch', () => {
  beforeEach(() => setLocaleForTests('nl'));

  it('maps the same branches to Dutch texts', () => {
    expect(mapSocialLoginError(offline, 'google')).toBe(
      'We konden BeSync niet bereiken. Controleer je verbinding en probeer het opnieuw.',
    );
    expect(mapSocialLoginError(http(401, 'Your Apple account email is not verified'), 'apple')).toBe(
      'Je e-mailadres bij Apple is niet geverifieerd. Verifieer het bij Apple en probeer het opnieuw.',
    );
    expect(mapSocialLoginError(http(409), 'google')).toBe(
      'Er bestaat al een account met dit e-mailadres. Meld je aan met je wachtwoord.',
    );
    expect(mapSocialLoginError(http(429), 'google')).toBe(
      'Te veel pogingen. Wacht een paar minuten en probeer het opnieuw.',
    );
    expect(mapSocialLoginError(http(500), 'google')).toBe('Er ging iets mis. Probeer het opnieuw.');
    expect(mapSocialLoginError(new SocialAuthError('X', 'x'), 'apple')).toBe(
      'Aanmelden met Apple is niet voltooid. Probeer het opnieuw.',
    );
  });

  it('still recognises the English server text of a replay refusal and shows it in Dutch', () => {
    expect(mapSocialLoginError(http(401, 'Please update the app to continue.'), 'apple')).toBe(
      'Werk de app bij om verder te gaan.',
    );
    expect(mapDeletionError(http(401, 'x', 'SOCIAL_NONCE_INVALID'), 'google')).toBe(
      'De aanmelding is verlopen of klopte niet. Probeer het opnieuw.',
    );
  });

  it('keeps the server message for deletion and translates the fallbacks', () => {
    expect(mapDeletionError(http(403, 'Server says no.'), 'google')).toBe('Server says no.');
    expect(mapDeletionError(http(429))).toBe('Te veel pogingen. Wacht even en probeer het opnieuw.');
    expect(mapDeletionError(new SocialAuthError('X', 'x'), 'google')).toBe(
      'Bevestigen met Google is niet voltooid. Probeer het opnieuw.',
    );
  });
});
