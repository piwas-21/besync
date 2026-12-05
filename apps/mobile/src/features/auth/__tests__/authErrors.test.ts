import { setLocaleForTests } from '../../../i18n';
import { mapAuthError } from '../authErrors';
import { evaluatePassword } from '../passwordRules';

const http = (status: number, message = 'raw server text') =>
  Object.assign(new Error(`Request failed with status code ${status}`), { response: { status, data: { message } } });

beforeEach(() => setLocaleForTests('en'));
afterEach(() => setLocaleForTests(null));

describe('mapAuthError', () => {
  it.each([
    [401, 'login', "That email and password don't match. Check them and try again."],
    [409, 'register', 'There is already an account with that email. Try signing in instead.'],
    [403, 'login', "This account can't be used right now. Contact support if you think this is a mistake."],
    [429, 'login', 'Too many tries. Wait a few minutes and try again.'],
    [400, 'register', 'Something in your details was not accepted. Check them and try again.'],
    [422, 'register', 'Something in your details was not accepted. Check them and try again.'],
    [500, 'login', 'Something went wrong on our side. Try again in a moment.'],
    [503, 'register', 'Something went wrong on our side. Try again in a moment.'],
  ] as const)('maps %i on %s to a plain sentence', (status, attempt, expected) => {
    expect(mapAuthError(http(status), attempt)).toBe(expected);
  });

  it('never shows the server text or the axios text', () => {
    for (const status of [400, 401, 403, 404, 409, 429, 500]) {
      const text = mapAuthError(http(status, 'Invalid credentials'), 'login');
      expect(text).not.toMatch(/Invalid credentials|status code|raw server text/);
    }
  });

  it('a 409 while signing in is not "email taken"', () => {
    expect(mapAuthError(http(409), 'login')).toBe('Login failed. Please try again.');
  });

  it('reports a request that got no answer as a connection problem', () => {
    const offline = Object.assign(new Error('Network Error'), { isAxiosError: true });
    expect(mapAuthError(offline, 'login')).toBe("We can't reach BeSync. Check your connection and try again.");
  });

  it('falls back to the screen copy for anything else', () => {
    expect(mapAuthError(new Error('boom'), 'login')).toBe('Login failed. Please try again.');
    expect(mapAuthError('boom', 'register')).toBe('Registration failed. Please try again.');
    expect(mapAuthError(null, 'register')).toBe('Registration failed. Please try again.');
  });

  it('speaks Dutch', () => {
    setLocaleForTests('nl');
    expect(mapAuthError(http(401), 'login')).toBe(
      'Dat e-mailadres en wachtwoord kloppen niet bij elkaar. Controleer ze en probeer het opnieuw.',
    );
  });
});

describe('evaluatePassword', () => {
  const met = (password: string) => evaluatePassword(password).filter((r) => r.met).map((r) => r.key);

  it('lists the four rules in order, none met for an empty password', () => {
    expect(evaluatePassword('').map((r) => r.key)).toEqual(['length', 'upper', 'lower', 'number']);
    expect(met('')).toEqual([]);
  });

  it('meets each rule on its own', () => {
    expect(met('abcdefgh')).toEqual(['length', 'lower']);
    expect(met('ABCDEFGH')).toEqual(['length', 'upper']);
    expect(met('12345678')).toEqual(['length', 'number']);
    expect(met('aA1')).toEqual(['upper', 'lower', 'number']);
  });

  it('is all met exactly when the register schema accepts the password', () => {
    expect(met('Abcdefg1')).toEqual(['length', 'upper', 'lower', 'number']);
    expect(met('Abcdef1')).not.toContain('length');
  });
});
