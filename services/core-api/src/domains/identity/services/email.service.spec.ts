/**
 * EmailService - Ethereal is opt-in (EMAIL_DEV_TRANSPORT), never in production, no preview URLs in production
 */

import { Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import {
  EmailService,
  MAIL_DISABLED_MESSAGE,
  SMTP_NOT_CONFIGURED_MESSAGE,
  describeMailError,
} from './email.service';

jest.mock('nodemailer', () => ({
  createTransport: jest.fn(),
  createTestAccount: jest.fn(),
  getTestMessageUrl: jest.fn(),
}));

const mocked = nodemailer as unknown as {
  createTransport: jest.Mock;
  createTestAccount: jest.Mock;
  getTestMessageUrl: jest.Mock;
};

const config = (values: Record<string, string>) => ({
  get: (key: string, fallback?: string) => values[key] ?? fallback,
});

const SMTP = {
  SMTP_HOST: 'smtp.example.test',
  SMTP_USER: 'apikey',
  SMTP_PASS: 'pw',
  SMTP_PORT: '587',
};
const mail = { to: 'a@b.co', subject: 's', html: '<p>x</p>' };

describe('EmailService', () => {
  const originalEnv = process.env.NODE_ENV;
  let sendMail: jest.Mock;

  const build = (nodeEnv: string | undefined, values: Record<string, string>) => {
    if (nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = nodeEnv;
    return new EmailService(config(values) as any);
  };

  beforeEach(() => {
    jest.clearAllMocks();
    sendMail = jest.fn().mockResolvedValue({ messageId: 'm1', envelope: {} });
    mocked.createTransport.mockReturnValue({ sendMail });
    mocked.createTestAccount.mockResolvedValue({ user: 'eth-user', pass: 'eth-pass' });
    mocked.getTestMessageUrl.mockReturnValue('https://ethereal.email/message/abc');
  });

  afterAll(() => {
    if (originalEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalEnv;
  });

  describe.each([['production'], ['staging'], [undefined]])(
    'NODE_ENV=%p without SMTP',
    (nodeEnv) => {
      it('refuses to send, with a clear error, and never creates an Ethereal account', async () => {
        const service = build(nodeEnv, {});
        const errorSpy = jest
          .spyOn((service as any).logger, 'error')
          .mockImplementation(() => undefined);

        await expect(service.sendEmail(mail)).resolves.toBe(false);

        expect(mocked.createTestAccount).not.toHaveBeenCalled();
        expect(mocked.createTransport).not.toHaveBeenCalled();
        expect(sendMail).not.toHaveBeenCalled();
        expect(errorSpy).toHaveBeenCalledWith(SMTP_NOT_CONFIGURED_MESSAGE);
      });

      it('logs the misconfiguration at startup', () => {
        const logger = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
        build(nodeEnv, {});
        expect(logger).toHaveBeenCalledWith(SMTP_NOT_CONFIGURED_MESSAGE);
        logger.mockRestore();
      });

      it('does not send reset or verification links either', async () => {
        const service = build(nodeEnv, {});
        jest.spyOn((service as any).logger, 'error').mockImplementation(() => undefined);

        await expect(service.sendPasswordResetEmail('a@b.co', 'tok')).resolves.toBe(false);
        await expect(service.sendVerificationEmail('a@b.co', 'tok')).resolves.toBe(false);
        expect(sendMail).not.toHaveBeenCalled();
      });
    }
  );

  it('uses the configured SMTP in production', async () => {
    const service = build('production', SMTP);

    await expect(service.sendEmail(mail)).resolves.toBe(true);

    expect(mocked.createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: 'smtp.example.test',
        port: 587,
        auth: { user: 'apikey', pass: 'pw' },
      })
    );
    expect(mocked.createTestAccount).not.toHaveBeenCalled();
  });

  describe('error logging does not leak recipient addresses', () => {
    const smtpError = Object.assign(new Error('550 5.1.1 <person@example.com> does not exist'), {
      code: 'EENVELOPE',
      responseCode: 550,
      command: 'RCPT TO',
      response: '550 5.1.1 <person@example.com> does not exist',
      address: 'person@example.com',
    });

    it('logs the code and a message with the address removed, never the raw error', async () => {
      sendMail.mockRejectedValue(smtpError);
      const service = build('production', SMTP);
      const errorSpy = jest
        .spyOn((service as any).logger, 'error')
        .mockImplementation(() => undefined);

      await expect(service.sendEmail({ ...mail, to: 'person@example.com' })).resolves.toBe(false);

      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(errorSpy.mock.calls[0]).toHaveLength(1); // no second argument (the raw error object)
      const logged = String(errorSpy.mock.calls[0]![0]);
      expect(logged).toContain('EENVELOPE');
      expect(logged).toContain('550');
      expect(logged).not.toContain('person@example.com');
      expect(logged).not.toContain('person');
    });

    it('describeMailError copes with non-Error values', () => {
      expect(describeMailError(undefined)).toBe('unknown error');
      expect(describeMailError('boom to a@b.co')).toBe('unknown error');
      expect(describeMailError({ message: 'x@y.zz refused' })).toBe('[address] refused');
    });

    it.each([
      ['550 <person@example.com>: unknown', '550 <[address]>: unknown'],
      ['rcpt a@b@c, then d@e;', 'rcpt [address], then [address];'],
      ['@start end@ @ kept', '@start end@ @ kept'],
    ])('describeMailError masks addresses in %j', (message, expected) => {
      expect(describeMailError({ message })).toBe(expected);
    });

    it('describeMailError stays fast on a long run without an address', () => {
      const started = Date.now();
      describeMailError({ message: 'a'.repeat(200_000) });
      expect(Date.now() - started).toBeLessThan(1000);
    });
  });

  it('never logs the preview URL (it contains the reset link) in production', async () => {
    const service = build('production', SMTP);
    const logSpy = jest.spyOn((service as any).logger, 'log');

    await service.sendEmail(mail);

    expect(mocked.getTestMessageUrl).not.toHaveBeenCalled();
    for (const [message] of logSpy.mock.calls) {
      expect(String(message)).not.toContain('ethereal');
      expect(String(message)).not.toContain('Preview URL');
    }
  });

  describe('development / test without EMAIL_DEV_TRANSPORT', () => {
    it.each(['development', 'test'])(
      'sends nothing and never calls Ethereal in NODE_ENV=%s, and warns that mail is disabled',
      async (nodeEnv) => {
        const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
        const service = build(nodeEnv, {});

        await expect(service.sendEmail(mail)).resolves.toBe(false);
        await expect(service.sendVerificationEmail('a@b.test', 'tok')).resolves.toBe(false);

        expect(mocked.createTestAccount).not.toHaveBeenCalled();
        expect(mocked.createTransport).not.toHaveBeenCalled();
        expect(sendMail).not.toHaveBeenCalled();
        expect(warn).toHaveBeenCalledWith(MAIL_DISABLED_MESSAGE);
        warn.mockRestore();
      }
    );

    it.each(['ETHEREAL', 'smtp', ''])(
      'EMAIL_DEV_TRANSPORT=%p (only the value ethereal, any case, opts in)',
      async (value) => {
        const service = build('development', { EMAIL_DEV_TRANSPORT: value });
        jest.spyOn(service['logger'], 'warn').mockImplementation(() => undefined);
        const sent = await service.sendEmail(mail);
        // 'ETHEREAL' (case-insensitive) opts in; anything else does not
        expect(sent).toBe(value === 'ETHEREAL');
        expect(mocked.createTestAccount).toHaveBeenCalledTimes(value === 'ETHEREAL' ? 1 : 0);
      }
    );

    it('uses SMTP when it is configured, with or without EMAIL_DEV_TRANSPORT', async () => {
      const service = build('development', {
        SMTP_HOST: '127.0.0.1',
        SMTP_USER: 'u',
        SMTP_PASS: 'p',
      });
      await expect(service.sendEmail(mail)).resolves.toBe(true);
      expect(mocked.createTestAccount).not.toHaveBeenCalled();
      expect(mocked.createTransport).toHaveBeenCalledWith(
        expect.objectContaining({ host: '127.0.0.1' })
      );
    });
  });

  describe('EMAIL_DEV_TRANSPORT=ethereal in production-like mode', () => {
    it.each(['production', 'staging', undefined])('is ignored for NODE_ENV=%p', async (nodeEnv) => {
      const service = build(nodeEnv, { EMAIL_DEV_TRANSPORT: 'ethereal' });
      jest.spyOn(service['logger'], 'error').mockImplementation(() => undefined);

      await expect(service.sendEmail(mail)).resolves.toBe(false);

      expect(mocked.createTestAccount).not.toHaveBeenCalled();
      expect(mocked.createTransport).not.toHaveBeenCalled();
    });
  });

  describe('development / test with EMAIL_DEV_TRANSPORT=ethereal', () => {
    it.each(['development', 'test'])('uses Ethereal in NODE_ENV=%s', async (nodeEnv) => {
      const service = build(nodeEnv, { EMAIL_DEV_TRANSPORT: 'ethereal' });

      await expect(service.sendEmail(mail)).resolves.toBe(true);

      expect(mocked.createTestAccount).toHaveBeenCalledTimes(1);
      expect(mocked.createTransport).toHaveBeenCalledWith(
        expect.objectContaining({ host: 'smtp.ethereal.email', port: 587, requireTLS: true })
      );
    });

    it('creates the Ethereal account once, even for concurrent sends', async () => {
      const service = build('development', { EMAIL_DEV_TRANSPORT: 'ethereal' });

      await Promise.all([service.sendEmail(mail), service.sendEmail(mail)]);

      expect(mocked.createTestAccount).toHaveBeenCalledTimes(1);
    });

    it('logs the preview URL', async () => {
      const service = build('development', { EMAIL_DEV_TRANSPORT: 'ethereal' });
      const logSpy = jest.spyOn((service as any).logger, 'log');

      await service.sendEmail(mail);

      expect(logSpy).toHaveBeenCalledWith('Preview URL: https://ethereal.email/message/abc');
    });

    it('returns false when the Ethereal account cannot be created', async () => {
      mocked.createTestAccount.mockRejectedValue(new Error('offline'));
      const service = build('development', { EMAIL_DEV_TRANSPORT: 'ethereal' });
      jest.spyOn((service as any).logger, 'error').mockImplementation(() => undefined);

      await expect(service.sendEmail(mail)).resolves.toBe(false);
    });
  });
});
