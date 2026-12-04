import {
  validateSignalMessage,
  mapSyncSignalError,
  MIN_SIGNAL_MESSAGE_LENGTH,
  MAX_SIGNAL_MESSAGE_LENGTH,
} from '../syncSignal';

import { setLocaleForTests } from '../../i18n';

const httpError = (status: number, message?: string) => ({
  response: { status, data: message ? { message } : undefined },
});

describe('validateSignalMessage', () => {
  it('rejects empty and whitespace-only input', () => {
    expect(validateSignalMessage('').valid).toBe(false);
    expect(validateSignalMessage('        \n  ').valid).toBe(false);
  });

  it('judges on the trimmed length', () => {
    const r = validateSignalMessage('   123456789   ');
    expect(r).toHaveLength(9);
    expect(r.valid).toBe(false);
    expect(r.error).toContain(String(MIN_SIGNAL_MESSAGE_LENGTH));
  });

  it('accepts the boundaries 10 and 500', () => {
    expect(validateSignalMessage('a'.repeat(MIN_SIGNAL_MESSAGE_LENGTH)).valid).toBe(true);
    expect(validateSignalMessage('a'.repeat(MAX_SIGNAL_MESSAGE_LENGTH)).valid).toBe(true);
  });

  it('rejects 501 characters', () => {
    const r = validateSignalMessage('a'.repeat(MAX_SIGNAL_MESSAGE_LENGTH + 1));
    expect(r.valid).toBe(false);
    expect(r.error).toContain(String(MAX_SIGNAL_MESSAGE_LENGTH));
  });

  it('returns the trimmed message to send', () => {
    expect(validateSignalMessage('  I love your hiking photos  ').trimmed).toBe('I love your hiking photos');
  });
});

describe('mapSyncSignalError', () => {
  it('429 offers Premium to free users only', () => {
    const free = mapSyncSignalError(httpError(429), { isPremium: false });
    expect(free.message).toBe("You've used today's Sync Signals.");
    expect(free.action).toBe('premium');
    expect(mapSyncSignalError(httpError(429)).action).toBe('none');
    expect(mapSyncSignalError(httpError(429), {}).message).toMatch(/refresh tomorrow/);
    expect(mapSyncSignalError(httpError(429), { isPremium: true }).action).toBe('none');
  });

  it('409 is already sent with no link', () => {
    const r = mapSyncSignalError(httpError(409));
    expect(r.message).toMatch(/already sent/i);
    expect(r.action).toBe('none');
  });

  it('403 links to Verification', () => {
    const r = mapSyncSignalError(httpError(403), { isPremium: true });
    expect(r.message).toBe('Verify your email or phone to send Sync Signals.');
    expect(r.action).toBe('verification');
  });

  it('403 for an inactive account is neutral with no verification link', () => {
    const r = mapSyncSignalError(httpError(403, 'Your account cannot send Sync Signals'));
    expect(r.message).toBe("Your account can't send Sync Signals right now.");
    expect(r.action).toBe('none');
  });

  it('403 verification message still links to Verification', () => {
    const r = mapSyncSignalError(
      httpError(403, 'Verify your email or phone number before sending Sync Signals'),
    );
    expect(r.action).toBe('verification');
  });

  it('404 removes the profile', () => {
    const r = mapSyncSignalError(httpError(404));
    expect(r.message).toMatch(/no longer available/i);
    expect(r.action).toBe('removeProfile');
  });

  it('falls back for 400, 500 and non-HTTP errors', () => {
    expect(mapSyncSignalError(httpError(400)).action).toBe('none');
    expect(mapSyncSignalError(httpError(500)).message).toMatch(/try again/i);
    expect(mapSyncSignalError(new Error('network')).action).toBe('none');
    expect(mapSyncSignalError(undefined).action).toBe('none');
  });
});

describe('Sync Signal texts in Dutch', () => {
  beforeEach(() => setLocaleForTests('nl'));
  afterEach(() => setLocaleForTests(null));

  it('validation errors', () => {
    expect(validateSignalMessage('').error).toBe('Schrijf een kort bericht over waarom je contact opneemt.');
    expect(validateSignalMessage('abc').error).toBe(
      `Je bericht moet minstens ${MIN_SIGNAL_MESSAGE_LENGTH} tekens bevatten.`,
    );
    expect(validateSignalMessage('a'.repeat(MAX_SIGNAL_MESSAGE_LENGTH + 1)).error).toBe(
      `Je bericht mag maximaal ${MAX_SIGNAL_MESSAGE_LENGTH} tekens bevatten.`,
    );
  });

  it('error messages and action labels', () => {
    expect(mapSyncSignalError(httpError(429), { isPremium: false })).toMatchObject({
      message: 'Je hebt de Sync Signals van vandaag gebruikt.',
      actionLabel: 'Lees meer over Premium',
    });
    expect(mapSyncSignalError(httpError(403))).toMatchObject({ actionLabel: 'Ga naar verificatie' });
    expect(mapSyncSignalError(httpError(404)).message).toBe('Dit profiel is niet meer beschikbaar.');
    expect(mapSyncSignalError(httpError(500)).message).toBe('Er ging iets mis. Probeer het opnieuw.');
  });

  it('recognises the account-restricted 403 from the server text and answers in Dutch', () => {
    expect(mapSyncSignalError(httpError(403, 'Your account cannot send Sync Signals')).message).toBe(
      'Met je account kun je nu geen Sync Signals sturen.',
    );
  });
});
