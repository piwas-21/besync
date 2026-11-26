import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { SocialLoginDto, SocialNonceDto } from './social-login.dto';

const errorsFor = async <T extends object>(cls: new () => T, plain: object) =>
  (
    await validate(plainToInstance(cls, plain), { whitelist: true, forbidNonWhitelisted: true })
  ).map((e) => e.property);

describe('SocialLoginDto', () => {
  const base = { provider: 'google', idToken: 'abc.def.ghi' };

  it('accepts a token without a nonce (older app versions)', async () => {
    expect(await errorsFor(SocialLoginDto, base)).toEqual([]);
  });

  it('accepts an optional nonce of up to 128 characters', async () => {
    expect(await errorsFor(SocialLoginDto, { ...base, nonce: 'n'.repeat(43) })).toEqual([]);
    expect(await errorsFor(SocialLoginDto, { ...base, nonce: 'n'.repeat(128) })).toEqual([]);
  });

  it('refuses a longer or non-string nonce', async () => {
    expect(await errorsFor(SocialLoginDto, { ...base, nonce: 'n'.repeat(129) })).toContain('nonce');
    expect(await errorsFor(SocialLoginDto, { ...base, nonce: 7 })).toContain('nonce');
  });
});

describe('SocialNonceDto', () => {
  it.each(['login', 'link', 'delete'])('accepts the purpose %s', async (purpose) => {
    expect(await errorsFor(SocialNonceDto, { purpose })).toEqual([]);
  });

  it('refuses a missing, unknown or non-string purpose and unknown fields', async () => {
    expect(await errorsFor(SocialNonceDto, {})).toContain('purpose');
    expect(await errorsFor(SocialNonceDto, { purpose: 'admin' })).toContain('purpose');
    expect(await errorsFor(SocialNonceDto, { purpose: 1 })).toContain('purpose');
    expect(await errorsFor(SocialNonceDto, { purpose: 'login', userId: 'x' })).toContain('userId');
  });
});
