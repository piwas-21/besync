import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { normalizeEmail } from './normalize-email';
import { LoginDto } from './login.dto';
import { RegisterDto } from './register.dto';
import { RequestPasswordResetDto } from './password-reset.dto';
import { ResendVerificationDto } from './verify-email.dto';

describe('normalizeEmail', () => {
  it('trims and lower-cases', () => {
    expect(normalizeEmail('  Foo.Bar@Example.COM \n')).toBe('foo.bar@example.com');
  });
});

describe('email DTO transforms', () => {
  const cases: Array<[string, new () => object, Record<string, unknown>]> = [
    ['LoginDto', LoginDto, { password: 'SecureP@ss123' }],
    ['RegisterDto', RegisterDto, { password: 'SecureP@ss123' }],
    ['RequestPasswordResetDto', RequestPasswordResetDto, {}],
    ['ResendVerificationDto', ResendVerificationDto, {}],
  ];

  it.each(cases)('%s normalises the email before validation', async (_name, Dto, extra) => {
    const dto = plainToInstance(Dto, { email: '  Person@Example.COM ', ...extra }) as {
      email: string;
    };

    expect(dto.email).toBe('person@example.com');
    expect(await validate(dto)).toHaveLength(0);
  });

  it('leaves a non-string alone so @IsEmail rejects it', async () => {
    const dto = plainToInstance(LoginDto, { email: 42, password: 'SecureP@ss123' });

    expect(dto.email).toBe(42);
    expect((await validate(dto)).length).toBeGreaterThan(0);
  });

  it('still rejects an invalid address', async () => {
    const dto = plainToInstance(LoginDto, { email: ' not-an-email ', password: 'SecureP@ss123' });

    expect((await validate(dto)).length).toBeGreaterThan(0);
  });
});
