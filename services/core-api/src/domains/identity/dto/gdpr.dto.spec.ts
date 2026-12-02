import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { DeleteAccountDto, RecordConsentDto } from './gdpr.dto';

const errorsFor = async <T extends object>(cls: new () => T, plain: object) =>
  (
    await validate(plainToInstance(cls, plain), { whitelist: true, forbidNonWhitelisted: true })
  ).map((e) => e.property);

describe('DeleteAccountDto', () => {
  it('accepts a password proof', async () => {
    expect(await errorsFor(DeleteAccountDto, { password: 'secret' })).toEqual([]);
  });

  it('accepts a social proof', async () => {
    expect(
      await errorsFor(DeleteAccountDto, { socialProvider: 'google', idToken: 'abc.def.ghi' })
    ).toEqual([]);
  });

  it('accepts an empty body (the service answers 401 "confirm it is you", not a validation error)', async () => {
    expect(await errorsFor(DeleteAccountDto, {})).toEqual([]);
  });

  it('rejects an unknown provider, empty or non-string values and unknown fields', async () => {
    expect(
      await errorsFor(DeleteAccountDto, { socialProvider: 'facebook', idToken: 'x' })
    ).toContain('socialProvider');
    expect(await errorsFor(DeleteAccountDto, { password: '' })).toContain('password');
    expect(await errorsFor(DeleteAccountDto, { password: 123 })).toContain('password');
    expect(await errorsFor(DeleteAccountDto, { idToken: '' })).toContain('idToken');
    expect(await errorsFor(DeleteAccountDto, { confirm: 'DELETE' })).toContain('confirm');
  });

  it('caps the password length (bcrypt DoS guard)', async () => {
    expect(await errorsFor(DeleteAccountDto, { password: 'a'.repeat(129) })).toContain('password');
  });

  it('accepts an optional nonce of up to 128 characters and refuses a longer or non-string one', async () => {
    const social = { socialProvider: 'google', idToken: 'abc.def.ghi' };
    expect(await errorsFor(DeleteAccountDto, { ...social, nonce: 'n'.repeat(128) })).toEqual([]);
    expect(await errorsFor(DeleteAccountDto, { ...social, nonce: 'n'.repeat(129) })).toContain(
      'nonce'
    );
    expect(await errorsFor(DeleteAccountDto, { ...social, nonce: 42 })).toContain('nonce');
  });
});

describe('RecordConsentDto', () => {
  const base = { privacyPolicy: true, termsOfService: true, dataProcessing: true };

  it('accepts the required booleans, optional marketing and optional version', async () => {
    expect(await errorsFor(RecordConsentDto, base)).toEqual([]);
    expect(
      await errorsFor(RecordConsentDto, { ...base, marketingEmails: false, version: '2026-11' })
    ).toEqual([]);
  });

  it('refuses the special-category consents (T-114: only the sensitive-field endpoints record them)', async () => {
    expect(await errorsFor(RecordConsentDto, { ...base, sensitiveReligion: true })).toContain(
      'sensitiveReligion'
    );
    expect(await errorsFor(RecordConsentDto, { ...base, sensitivePolitics: true })).toContain(
      'sensitivePolitics'
    );
  });

  it('accepts an analytics-only answer (each type is recorded independently)', async () => {
    expect(await errorsFor(RecordConsentDto, { analytics: true })).toEqual([]);
    expect(await errorsFor(RecordConsentDto, { analytics: false })).toEqual([]);
    expect(await errorsFor(RecordConsentDto, { analytics: 'yes' })).toContain('analytics');
  });

  it('rejects analytics mixed with only some of the core answers, and a null analytics', async () => {
    expect(await errorsFor(RecordConsentDto, { privacyPolicy: true, analytics: false })).toEqual(
      expect.arrayContaining(['termsOfService', 'dataProcessing'])
    );
    expect(await errorsFor(RecordConsentDto, { analytics: null })).toContain('analytics');
    expect(await errorsFor(RecordConsentDto, { ...base, analytics: true })).toEqual([]);
  });

  it('rejects a non-boolean and an oversized version', async () => {
    expect(await errorsFor(RecordConsentDto, { ...base, privacyPolicy: 'yes' })).toContain(
      'privacyPolicy'
    );
    expect(await errorsFor(RecordConsentDto, { ...base, marketingEmails: 'yes' })).toContain(
      'marketingEmails'
    );
    expect(await errorsFor(RecordConsentDto, { ...base, version: 'v'.repeat(33) })).toContain(
      'version'
    );
  });
});
