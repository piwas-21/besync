import { forgotPasswordSchema, loginSchema, registerSchema } from '../validation';
import { setLocaleForTests } from '../../i18n';

// The schemas are imported above, before any locale is set: messages must follow the locale at parse time.

type Issue = { path: PropertyKey[]; message: string };
const issues = (result: { success: boolean; error?: { issues: Issue[] } }): Issue[] =>
  result.success ? [] : (result.error?.issues ?? []);
const messages = (result: { success: boolean; error?: { issues: Issue[] } }): string[] =>
  issues(result).map((i) => i.message);

afterEach(() => setLocaleForTests(null));

const validRegister = { email: 'a@b.nl', password: 'Abcdef12', confirmPassword: 'Abcdef12' };

describe('schema rules (language independent)', () => {
  beforeEach(() => setLocaleForTests('en'));

  it('loginSchema: email required and valid, password required and 8+', () => {
    expect(loginSchema.safeParse({ email: 'a@b.nl', password: 'abcdefgh' }).success).toBe(true);
    expect(loginSchema.safeParse({ email: 'a@b.nl', password: 'abcdefg' }).success).toBe(false);
    expect(loginSchema.safeParse({ email: 'not-an-email', password: 'abcdefgh' }).success).toBe(false);
    expect(loginSchema.safeParse({ email: '', password: '' }).success).toBe(false);
    expect(loginSchema.safeParse({ email: 'a@b.nl' }).success).toBe(false);
  });

  it('registerSchema: complexity regex and matching confirmation', () => {
    expect(registerSchema.safeParse(validRegister).success).toBe(true);
    expect(registerSchema.safeParse({ ...validRegister, password: 'abcdefgh', confirmPassword: 'abcdefgh' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...validRegister, password: 'ABCDEFGH1', confirmPassword: 'ABCDEFGH1' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...validRegister, password: 'Abcdefgh', confirmPassword: 'Abcdefgh' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...validRegister, confirmPassword: 'Abcdef13' }).success).toBe(false);
  });

  it('registerSchema: the mismatch is reported on confirmPassword', () => {
    const result = registerSchema.safeParse({ ...validRegister, confirmPassword: 'Abcdef13' });
    expect(issues(result).map((i) => i.path)).toEqual([['confirmPassword']]);
  });

  it('forgotPasswordSchema: a valid email only', () => {
    expect(forgotPasswordSchema.safeParse({ email: 'a@b.nl' }).success).toBe(true);
    expect(forgotPasswordSchema.safeParse({ email: 'nope' }).success).toBe(false);
    expect(forgotPasswordSchema.safeParse({ email: '' }).success).toBe(false);
  });
});

describe('messages in English', () => {
  beforeEach(() => setLocaleForTests('en'));

  it('loginSchema', () => {
    expect(messages(loginSchema.safeParse({ email: '', password: '' }))).toEqual(
      expect.arrayContaining(['Email is required', 'Password is required']),
    );
    expect(messages(loginSchema.safeParse({ email: 'nope', password: 'abc' }))).toEqual([
      'Please enter a valid email',
      'Password must be at least 8 characters',
    ]);
  });

  it('registerSchema', () => {
    expect(messages(registerSchema.safeParse({ email: 'a@b.nl', password: 'abcdefgh', confirmPassword: '' }))).toEqual(
      expect.arrayContaining([
        'Password must contain uppercase, lowercase, and number',
        'Please confirm your password',
      ]),
    );
    expect(messages(registerSchema.safeParse({ ...validRegister, confirmPassword: 'x' }))).toEqual([
      'Passwords do not match',
    ]);
  });

  it('forgotPasswordSchema', () => {
    expect(messages(forgotPasswordSchema.safeParse({ email: '' }))).toContain('Email is required');
    expect(messages(forgotPasswordSchema.safeParse({ email: 'nope' }))).toEqual(['Please enter a valid email']);
  });
});

describe('messages in Dutch, with the locale set after import', () => {
  beforeEach(() => setLocaleForTests('nl'));

  it('loginSchema', () => {
    expect(messages(loginSchema.safeParse({ email: '', password: '' }))).toEqual(
      expect.arrayContaining(['E-mailadres is verplicht', 'Wachtwoord is verplicht']),
    );
    expect(messages(loginSchema.safeParse({ email: 'nope', password: 'abc' }))).toEqual([
      'Vul een geldig e-mailadres in',
      'Wachtwoord moet minimaal 8 tekens bevatten',
    ]);
  });

  it('registerSchema', () => {
    expect(messages(registerSchema.safeParse({ email: 'a@b.nl', password: 'abcdefgh', confirmPassword: '' }))).toEqual(
      expect.arrayContaining([
        'Wachtwoord moet een hoofdletter, een kleine letter en een cijfer bevatten',
        'Bevestig je wachtwoord',
      ]),
    );
    expect(messages(registerSchema.safeParse({ ...validRegister, confirmPassword: 'x' }))).toEqual([
      'De wachtwoorden komen niet overeen',
    ]);
  });

  it('forgotPasswordSchema', () => {
    expect(messages(forgotPasswordSchema.safeParse({ email: '' }))).toContain('E-mailadres is verplicht');
    expect(messages(forgotPasswordSchema.safeParse({ email: 'nope' }))).toEqual(['Vul een geldig e-mailadres in']);
  });

  it('switches language between two parses of the same schema', () => {
    const input = { email: 'nope', password: 'abcdefgh' };
    expect(messages(loginSchema.safeParse(input))).toEqual(['Vul een geldig e-mailadres in']);
    setLocaleForTests('en');
    expect(messages(loginSchema.safeParse(input))).toEqual(['Please enter a valid email']);
  });
});
